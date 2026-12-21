import {
  createHmac,
  randomBytes,
  scryptSync,
  timingSafeEqual,
} from "node:crypto";
import type { RequestHandler } from "express";
import type { RowDataPacket } from "mysql2/promise";
import { getPool } from "./db.js";

export interface StudentProfile {
  prn: string;
  fullName: string;
  department: string | null;
}

export interface AuthPayload extends StudentProfile {
  role: "student";
  exp: number;
}

declare global {
  namespace Express {
    interface Request {
      student?: StudentProfile;
    }
  }
}

export function normalizePrn(prn: string): string {
  return prn.trim().toUpperCase();
}

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const parts = stored.split(":");
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  const actual = scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, "hex");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

function getSessionSecret(): string {
  if (process.env.SESSION_SECRET) return process.env.SESSION_SECRET;
  const fallback = process.env.GEMINI_API_KEY || process.env.DB_PASSWORD || process.env.ADMIN_PASSWORD || "campus-support-dev-secret";
  console.warn("SESSION_SECRET is unset; using a derived server-secret fallback. Set SESSION_SECRET in production.");
  return fallback;
}

function encode(value: object): string {
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}

export function signToken(profile: StudentProfile): string {
  const payload: AuthPayload = {
    ...profile,
    role: "student",
    exp: Math.floor(Date.now() / 1000) + 7 * 24 * 60 * 60,
  };
  const encoded = encode(payload);
  const signature = createHmac("sha256", getSessionSecret()).update(encoded).digest("base64url");
  return `${encoded}.${signature}`;
}

export function verifyToken(token: string): AuthPayload | null {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, signature] = parts;
  const expected = createHmac("sha256", getSessionSecret()).update(encoded).digest("base64url");
  const signatureBuffer = Buffer.from(signature);
  const expectedBuffer = Buffer.from(expected);
  if (signatureBuffer.length !== expectedBuffer.length || !timingSafeEqual(signatureBuffer, expectedBuffer)) return null;
  try {
    const payload = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as Partial<AuthPayload>;
    if (
      payload.role !== "student" ||
      typeof payload.prn !== "string" ||
      typeof payload.fullName !== "string" ||
      typeof payload.exp !== "number" ||
      payload.exp <= Math.floor(Date.now() / 1000)
    ) return null;
    return payload as AuthPayload;
  } catch {
    return null;
  }
}

export const requireStudent: RequestHandler = (request, response, next) => {
  const header = request.header("authorization");
  if (!header?.startsWith("Bearer ")) {
    response.status(401).json({ error: "Authentication required." });
    return;
  }
  const payload = verifyToken(header.slice(7).trim());
  if (!payload) {
    response.status(401).json({ error: "Your session is invalid or has expired." });
    return;
  }
  request.student = {
    prn: normalizePrn(payload.prn),
    fullName: payload.fullName,
    department: payload.department ?? null,
  };
  next();
};

interface StudentRow extends RowDataPacket {
  prn: string;
  full_name: string;
  department: string | null;
  password_hash: string;
}

export async function findStudentByPrn(prn: string): Promise<StudentRow | null> {
  const [rows] = await getPool().execute<StudentRow[]>(
    "SELECT prn, full_name, department, password_hash FROM students WHERE prn = ?",
    [normalizePrn(prn)],
  );
  return rows[0] ?? null;
}
