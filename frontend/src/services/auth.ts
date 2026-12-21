import type { AuthSession, StudentProfile } from "../types";

interface ApiError {
  error?: string;
}

async function readError(response: Response, fallback: string): Promise<string> {
  const body: unknown = await response.json().catch(() => null);
  return typeof body === "object" && body !== null && "error" in body
    ? String((body as ApiError).error)
    : fallback;
}

export async function login(prn: string, password: string): Promise<AuthSession> {
  const response = await fetch("/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ prn: prn.trim().toUpperCase(), password }),
  });
  if (!response.ok) throw new Error(await readError(response, "Unable to sign in."));
  return response.json() as Promise<AuthSession>;
}

export async function register(input: {
  fullName: string;
  prn: string;
  department?: string;
  password?: string;
}): Promise<AuthSession> {
  const response = await fetch("/api/auth/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      ...input,
      prn: input.prn.trim().toUpperCase(),
      department: input.department?.trim() || undefined,
    }),
  });
  if (!response.ok) throw new Error(await readError(response, "Unable to register."));
  return response.json() as Promise<AuthSession>;
}

export async function getMe(token: string): Promise<StudentProfile> {
  const response = await fetch("/api/auth/me", {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!response.ok) throw new Error(await readError(response, "Session expired."));
  const body = await response.json() as { student: StudentProfile };
  return body.student;
}

export async function logout(token?: string): Promise<void> {
  await fetch("/api/auth/logout", {
    method: "POST",
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
  }).catch(() => undefined);
}
