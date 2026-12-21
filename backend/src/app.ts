import express, { type ErrorRequestHandler } from "express";
import { rateLimit } from "express-rate-limit";
import { GoogleGenAI } from "@google/genai";
import { z } from "zod";
import type { RowDataPacket } from "mysql2/promise";
import {
  getPool,
  complaintRepository,
  complaintStatuses,
  departments,
  priorities,
  type ComplaintRepository,
} from "./db.js";
import {
  findStudentByPrn,
  hashPassword,
  normalizePrn,
  requireStudent,
  signToken,
  verifyPassword,
  verifyToken,
} from "./auth.js";

export interface Classification {
  is_complaint: boolean;
  department: (typeof departments)[number];
  priority: (typeof priorities)[number];
  location: string;
  summary: string;
  reply: string;
}

export type ChatGenerator = (message: string) => Promise<Classification>;

const chatRequestSchema = z.object({
  message: z.string().trim().min(1, "Enter a message.").max(12_000, "Messages must be 12,000 characters or fewer."),
  studentName: z.string().trim().max(100).optional(),
  postAnonymously: z.boolean().optional(),
});

const classificationSchema = z.object({
  is_complaint: z.boolean(),
  department: z.enum(departments),
  priority: z.enum(priorities),
  location: z.string().trim().min(1).max(150),
  summary: z.string().trim().min(1).max(255),
  reply: z.string().trim().min(1).max(2000),
});

const adminFiltersSchema = z.object({
  department: z.string().trim().min(1).max(50).optional(),
  status: z.enum(complaintStatuses).optional(),
  priority: z.enum(priorities).optional(),
  search: z.string().trim().max(255).optional(),
});

const complaintUpdateSchema = z.object({
  status: z.enum(complaintStatuses).optional(),
  department: z.enum(departments).optional(),
}).refine((value) => value.status !== undefined || value.department !== undefined);

const registrationSchema = z.object({
  fullName: z.string().trim().min(1, "Full name is required."),
  prn: z.string().trim().min(1, "PRN number is required."),
  department: z.string().trim().max(100).optional(),
  password: z.string().optional(),
});

const loginSchema = z.object({
  prn: z.string().trim().min(1, "PRN number is required."),
  password: z.string().min(1, "Password is required."),
});

let client: GoogleGenAI | undefined;

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error("Gemini API key is not configured.");
  client ??= new GoogleGenAI({ apiKey });
  return client;
}

async function classifyWithGemini(message: string): Promise<Classification> {
  const result = await getGeminiClient().interactions.create({
    model: process.env.GEMINI_MODEL || "gemini-4-hydrogen",
    system_instruction: [
      "You are the classification assistant for a college complaint management system.",
      "Return one JSON object with is_complaint (boolean), department, priority, location, summary, and reply.",
      `department must be exactly one of: ${departments.join(", ")}.`,
      `priority must be exactly one of: ${priorities.join(", ")}.`,
      "Treat greetings and general questions as non-complaints, answer helpfully, and ask whether they want to file a complaint.",
      "For complaints, identify the issue and route it to the best department. Use Not Specified when no location is given.",
      "Set a concise one-line summary. Prioritize urgent safety threats and severe essential utility disruptions appropriately.",
      "For complaint replies, be empathetic and confirm the routed department. Do not invent a ticket ID.",
    ].join(" "),
    input: message,
    response_format: {
      type: "text",
      mime_type: "application/json",
      schema: z.toJSONSchema(classificationSchema),
    },
    generation_config: { thinking_level: "high" },
  });

  const content = result.output_text;
  if (!content) throw new Error("The classification response was empty.");
  return classificationSchema.parse(JSON.parse(content));
}

export function createApp(
  classifyMessage: ChatGenerator = classifyWithGemini,
  repository: ComplaintRepository = complaintRepository,
) {
  const app = express();

  app.disable("x-powered-by");
  app.use(express.json({ limit: "20kb" }));

  app.get("/api/health", (_request, response) => {
    response.json({ status: "ok" });
  });

  app.post("/api/auth/register", async (request, response, next) => {
    const parsed = registrationSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? "Invalid registration details." });
      return;
    }
    const prn = normalizePrn(parsed.data.prn);
    const fullName = parsed.data.fullName.trim();
    const department = parsed.data.department?.trim() || null;
    const password = parsed.data.password?.trim() ? parsed.data.password : prn;
    try {
      await getPool().execute(
        `INSERT INTO students (prn, full_name, department, password_hash)
         VALUES (?, ?, ?, ?)`,
        [prn, fullName, department, hashPassword(password)],
      );
      const student = { prn, fullName, department };
      response.status(201).json({ token: signToken(student), student });
    } catch (error) {
      if (typeof error === "object" && error !== null && "code" in error && error.code === "ER_DUP_ENTRY") {
        response.status(409).json({ error: "PRN already registered. Please sign in." });
        return;
      }
      next(error);
    }
  });

  app.post("/api/auth/login", async (request, response) => {
    const parsed = loginSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(401).json({ error: parsed.error.issues[0]?.message ?? "Invalid PRN or password." });
      return;
    }
    const prn = normalizePrn(parsed.data.prn);
    const row = await findStudentByPrn(prn);
    if (!row || !verifyPassword(parsed.data.password, row.password_hash)) {
      response.status(401).json({ error: "Invalid PRN or password." });
      return;
    }
    const student = { prn: row.prn, fullName: row.full_name, department: row.department };
    response.json({ token: signToken(student), student });
  });

  app.get("/api/auth/me", requireStudent, async (request, response) => {
    if (!request.student) {
      response.status(401).json({ error: "Authentication required." });
      return;
    }
    const row = await findStudentByPrn(request.student.prn);
    if (!row) {
      response.status(401).json({ error: "Your account could not be found." });
      return;
    }
    response.json({
      student: { prn: row.prn, fullName: row.full_name, department: row.department },
    });
  });

  app.post("/api/auth/logout", (_request, response) => {
    response.json({ ok: true });
  });

  app.post("/api/auth/change-password", requireStudent, async (request, response) => {
    if (!request.student) {
      response.status(401).json({ error: "Authentication required." });
      return;
    }
    const password = typeof request.body?.password === "string" ? request.body.password : "";
    if (password.length < 6) {
      response.status(400).json({ error: "Password must be at least 6 characters." });
      return;
    }
    await getPool().execute(
      "UPDATE students SET password_hash = ? WHERE prn = ?",
      [hashPassword(password), request.student.prn],
    );
    response.json({ ok: true });
  });

  const requireAdmin: express.RequestHandler = (request, response, next) => {
    const provided = request.header("x-admin-password");
    const expected = process.env.ADMIN_PASSWORD || "admin123";
    if (!provided || provided !== expected) {
      response.status(401).json({ error: "Invalid admin password." });
      return;
    }
    next();
  };

  app.post(
    "/api/chat",
    rateLimit({
      windowMs: 15 * 60 * 1000,
      limit: 40,
      standardHeaders: "draft-8",
      legacyHeaders: false,
      message: { error: "Too many messages. Please wait a little before trying again." },
    }),
    async (request, response, next) => {
      const parsed = chatRequestSchema.safeParse(request.body);
      if (!parsed.success) {
        response.status(400).json({
          error: parsed.error.issues[0]?.message ?? "Please check your message and try again.",
        });
        return;
      }

      if (classifyMessage === classifyWithGemini && !process.env.GEMINI_API_KEY) {
        response.status(503).json({
          error: "Chat is not configured. Add GEMINI_API_KEY to the backend .env file.",
        });
        return;
      }

      try {
        const classification = await classifyMessage(parsed.data.message);
        if (!classification.is_complaint) {
          response.json({ reply: classification.reply, complaint: null });
          return;
        }

        let studentPrn: string | undefined;
        const authHeader = request.header("authorization");
        if (authHeader?.startsWith("Bearer ")) {
          const payload = verifyToken(authHeader.slice(7).trim());
          if (payload) studentPrn = normalizePrn(payload.prn);
        }
        const displayName = studentPrn
          ? (parsed.data.postAnonymously ? "Anonymous" : parsed.data.studentName || "Student")
          : (parsed.data.studentName || "Anonymous");

        const complaint = await repository.createComplaint({
          studentName: displayName,
          studentPrn,
          location: classification.location,
          originalMessage: parsed.data.message,
          summary: classification.summary,
          department: classification.department,
          priority: classification.priority,
        });
        response.json({
          reply: `${classification.reply} Your ticket ID is ${complaint.ticket_id}.`,
          complaint,
        });
      } catch (error) {
        const status =
          typeof error === "object" && error !== null && "status" in error
            ? error.status
            : undefined;
        const message =
          error instanceof Error
            ? error.message
            : typeof error === "object" && error !== null && "message" in error
              ? error.message
              : String(error);
        console.error(
          "Complaint classification failed:",
          status,
          message,
          JSON.stringify(error, null, 2),
        );
        next(error);
      }
    },
  );

  app.get("/api/complaints/my", requireStudent, async (request, response, next) => {
    if (!request.student) {
      response.status(401).json({ error: "Authentication required." });
      return;
    }
    try {
      const [complaints] = await getPool().execute<RowDataPacket[]>(
        `SELECT ticket_id, summary, department, priority, location, status, created_at, updated_at
         FROM complaints
         WHERE student_prn = ?
         ORDER BY created_at DESC`,
        [request.student.prn],
      );
      response.json({ complaints });
    } catch (error) {
      next(error);
    }
  });

  app.get("/api/complaints/track/:ticketId", async (request, response, next) => {
    const ticketId = request.params.ticketId.trim();
    if (!ticketId) {
      response.status(400).json({ error: "Ticket ID is required." });
      return;
    }
    try {
      const [rows] = await getPool().execute<RowDataPacket[]>(
        `SELECT ticket_id, summary, department, priority, location, status, created_at, updated_at
         FROM complaints
         WHERE UPPER(ticket_id) = UPPER(?)
         LIMIT 1`,
        [ticketId],
      );
      if (!rows[0]) {
        response.status(404).json({ error: "No complaint found with that Ticket ID." });
        return;
      }
      response.json({ complaint: rows[0] });
    } catch (error) {
      next(error);
    }
  });

  app.get("/api/admin/complaints", requireAdmin, async (request, response, next) => {
    const parsed = adminFiltersSchema.safeParse(request.query);
    if (!parsed.success) {
      response.status(400).json({ error: "Invalid complaint filters." });
      return;
    }
    try {
      response.json({ complaints: await repository.listComplaints(parsed.data) });
    } catch (error) {
      next(error);
    }
  });

  app.get("/api/admin/stats", requireAdmin, async (_request, response, next) => {
    try {
      response.json(await repository.getStats());
    } catch (error) {
      next(error);
    }
  });

  app.patch("/api/admin/complaints/:id", requireAdmin, async (request, response, next) => {
    const id = Number(request.params.id);
    const parsed = complaintUpdateSchema.safeParse(request.body);
    if (!Number.isSafeInteger(id) || id < 1 || !parsed.success) {
      response.status(400).json({ error: "Provide a valid complaint ID and update." });
      return;
    }
    try {
      const complaint = await repository.updateComplaint(id, parsed.data);
      if (!complaint) {
        response.status(404).json({ error: "Complaint not found." });
        return;
      }
      response.json({ complaint });
    } catch (error) {
      next(error);
    }
  });

  app.delete("/api/admin/complaints/:id", requireAdmin, async (request, response, next) => {
    const id = Number(request.params.id);
    if (!Number.isSafeInteger(id) || id < 1) {
      response.status(400).json({ error: "Provide a valid complaint ID." });
      return;
    }
    try {
      if (!(await repository.deleteComplaint(id))) {
        response.status(404).json({ error: "Complaint not found." });
        return;
      }
      response.status(204).end();
    } catch (error) {
      next(error);
    }
  });

  app.use((_request, response) => {
    response.status(404).json({ error: "The requested API route was not found." });
  });

  const errorHandler: ErrorRequestHandler = (error, _request, response, _next) => {
    if (error instanceof SyntaxError && "body" in error) {
      response.status(400).json({ error: "Request body must be valid JSON." });
      return;
    }

    console.error("Unhandled API error:", error instanceof Error ? error.name : "Unknown error");
    response.status(500).json({
      error: "The request could not be completed. Please try again.",
    });
  };

  app.use(errorHandler);
  return app;
}
