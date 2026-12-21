import type { ChatApiResponse, Complaint } from "../types";

interface ApiError {
  error?: string;
}

function isComplaint(value: unknown): value is Complaint {
  if (typeof value !== "object" || value === null) return false;
  const complaint = value as Record<string, unknown>;
  return (
    typeof complaint.id === "number" &&
    typeof complaint.ticket_id === "string" &&
    typeof complaint.student_name === "string" &&
    typeof complaint.location === "string" &&
    typeof complaint.original_message === "string" &&
    typeof complaint.summary === "string" &&
    typeof complaint.department === "string" &&
    (complaint.priority === "Low" || complaint.priority === "Medium" || complaint.priority === "High" || complaint.priority === "Urgent") &&
    (complaint.status === "Pending" || complaint.status === "In Progress" || complaint.status === "Resolved" || complaint.status === "Rejected") &&
    typeof complaint.created_at === "string" &&
    typeof complaint.updated_at === "string"
  );
}

export async function sendChatMessage(
  message: string,
  studentName: string,
  token?: string,
  postAnonymously = false,
): Promise<ChatApiResponse> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  const response = await fetch("/api/chat", {
    method: "POST",
    headers,
    body: JSON.stringify({ message, studentName, postAnonymously }),
  });

  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const apiMessage =
      typeof body === "object" && body !== null && "error" in body
        ? (body as ApiError).error
        : undefined;
    throw new Error(apiMessage || "Unable to get a response. Please try again.");
  }

  if (
    typeof body !== "object" ||
    body === null ||
    !("reply" in body) ||
    !("complaint" in body) ||
    typeof body.reply !== "string" ||
    (body.complaint !== null && !isComplaint(body.complaint))
  ) {
    throw new Error("The chat service returned an unexpected response.");
  }

  return {
    reply: body.reply,
    complaint: body.complaint,
  };
}
