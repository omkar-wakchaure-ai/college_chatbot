import assert from "node:assert/strict";
import { once } from "node:events";
import { test } from "node:test";
import type { AddressInfo } from "node:net";
import { createApp } from "../src/app.js";
import type { Complaint, ComplaintRepository, NewComplaint } from "../src/db.js";

const sampleComplaint: Complaint = {
  id: 1,
  ticket_id: "CMP-123456",
  student_name: "Asha",
  location: "Hostel B",
  original_message: "There is no water in my hostel.",
  summary: "Water outage in Hostel B",
  department: "Water Supply",
  priority: "High",
  status: "Pending",
  created_at: new Date("2026-01-01T10:00:00Z"),
  updated_at: new Date("2026-01-01T10:00:00Z"),
};

function createRepository(): ComplaintRepository {
  let complaint: Complaint | null = sampleComplaint;
  return {
    async createComplaint(input: NewComplaint) {
      return { ...sampleComplaint, student_name: input.studentName, location: input.location };
    },
    async listComplaints() {
      return complaint ? [complaint] : [];
    },
    async getStats() {
      return { total: 1, pending: 1, in_progress: 0, resolved: 0, departments: [{ department: "Water Supply", count: 1 }] };
    },
    async updateComplaint(id, updates) {
      if (id !== complaint?.id || !complaint) return null;
      complaint = { ...complaint, ...updates };
      return complaint;
    },
    async deleteComplaint(id) {
      if (id !== complaint?.id || !complaint) return false;
      complaint = null;
      return true;
    },
  };
}

async function withServer(run: (baseUrl: string) => Promise<void>, app = createApp()): Promise<void> {
  const server = app.listen(0);
  try {
    await once(server, "listening");
    const address = server.address() as AddressInfo;
    await run(`http://127.0.0.1:${address.port}`);
  } finally {
    server.close();
    await once(server, "close");
  }
}

test("classifies and stores a complaint, while general questions do not create tickets", async () => {
  const created: NewComplaint[] = [];
  const repository = createRepository();
  repository.createComplaint = async (input) => {
    created.push(input);
    return { ...sampleComplaint, student_name: input.studentName };
  };
  let isComplaint = true;
  const app = createApp(
    async () => ({
      is_complaint: isComplaint,
      department: "Water Supply",
      priority: "High",
      location: "Hostel B",
      summary: "Water outage in Hostel B",
      reply: "I’m sorry about the disruption. I routed this to Water Supply.",
    }),
    async () => "शुभ सकाळ.",
    repository,
  );

  await withServer(async (baseUrl) => {
    const complaintResponse = await fetch(`${baseUrl}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: "There is no water in my hostel.", studentName: "Asha" }),
    });
    assert.equal(complaintResponse.status, 200);
    const result = await complaintResponse.json() as { reply: string; complaint: Complaint };
    assert.match(result.reply, /CMP-123456/);
    assert.equal(result.complaint.ticket_id, "CMP-123456");
    assert.equal(created[0]?.studentName, "Asha");

    isComplaint = false;
    const generalResponse = await fetch(`${baseUrl}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: "Hello" }),
    });
    assert.equal(generalResponse.status, 200);
    assert.deepEqual(await generalResponse.json(), {
      reply: "I’m sorry about the disruption. I routed this to Water Supply.",
      complaint: null,
    });
    assert.equal(created.length, 1);
  }, app);
});

test("protects admin routes and supports status and department updates", async () => {
  const previousPassword = process.env.ADMIN_PASSWORD;
  process.env.ADMIN_PASSWORD = "test-password";
  const app = createApp(async () => ({
    is_complaint: false,
    department: "General / Other",
    priority: "Low",
    location: "Not Specified",
    summary: "Not a complaint",
    reply: "How can I help?",
  }), async () => "", createRepository());

  try {
    await withServer(async (baseUrl) => {
      const unauthorized = await fetch(`${baseUrl}/api/admin/stats`);
      assert.equal(unauthorized.status, 401);

      const headers = { "x-admin-password": "test-password", "Content-Type": "application/json" };
      const stats = await fetch(`${baseUrl}/api/admin/stats`, { headers });
      assert.equal(stats.status, 200);
      assert.equal((await stats.json() as { total: number }).total, 1);

      const updated = await fetch(`${baseUrl}/api/admin/complaints/1`, {
        method: "PATCH",
        headers,
        body: JSON.stringify({ status: "Resolved", department: "Electrical" }),
      });
      assert.equal(updated.status, 200);
      const body = await updated.json() as { complaint: Complaint };
      assert.equal(body.complaint.status, "Resolved");
      assert.equal(body.complaint.department, "Electrical");

      const filtered = await fetch(`${baseUrl}/api/admin/complaints?status=Resolved`, { headers });
      assert.equal(filtered.status, 200);
      assert.equal((await filtered.json() as { complaints: Complaint[] }).complaints.length, 1);
    }, app);
  } finally {
    if (previousPassword === undefined) delete process.env.ADMIN_PASSWORD;
    else process.env.ADMIN_PASSWORD = previousPassword;
  }
});

test("validates and translates text through the translation route", async () => {
  const receivedTexts: string[] = [];
  const app = createApp(
    async () => ({
      is_complaint: false,
      department: "General / Other",
      priority: "Low",
      location: "Not Specified",
      summary: "General question",
      reply: "How can I help?",
    }),
    async (text) => {
      receivedTexts.push(text);
      return "शुभ सकाळ.";
    },
    createRepository(),
  );

  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/translate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: "Good morning." }),
    });
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { translation: "शुभ सकाळ." });
    assert.deepEqual(receivedTexts, ["Good morning."]);

    const invalidResponse = await fetch(`${baseUrl}/api/translate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: "   " }),
    });
    assert.equal(invalidResponse.status, 400);
    assert.deepEqual(receivedTexts, ["Good morning."]);
  }, app);
});
