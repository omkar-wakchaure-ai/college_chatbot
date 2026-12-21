import { useEffect, useState, type FormEvent } from "react";
import type { AdminStats, Complaint, ComplaintPriority, ComplaintStatus } from "../types";

const statuses: ComplaintStatus[] = ["Pending", "In Progress", "Resolved", "Rejected"];
interface ApiError {
  error?: string;
}

async function adminRequest<T>(path: string, password: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      "x-admin-password": password,
      ...init?.headers,
    },
  });
  if (!response.ok) {
    const body: unknown = await response.json().catch(() => null);
    const message = typeof body === "object" && body !== null && "error" in body
      ? (body as ApiError).error
      : undefined;
    throw new Error(message || `Request failed (${response.status}).`);
  }
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

function priorityStyle(priority: ComplaintPriority): string {
  if (priority === "Urgent") return "bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-200";
  if (priority === "High") return "bg-orange-100 text-orange-800 dark:bg-orange-950 dark:text-orange-200";
  if (priority === "Medium") return "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200";
  return "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200";
}

function formatDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

export function AdminDashboard() {
  const [password, setPassword] = useState("");
  const [loginValue, setLoginValue] = useState("");
  const [loginError, setLoginError] = useState("");
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [department, setDepartment] = useState("");
  const [status, setStatus] = useState("");
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    if (!password) return;
    let active = true;
    const params = new URLSearchParams();
    if (department) params.set("department", department);
    if (status) params.set("status", status);
    if (search.trim()) params.set("search", search.trim());
    setLoading(true);
    setError("");
    Promise.all([
      adminRequest<{ complaints: Complaint[] }>(`/api/admin/complaints?${params.toString()}`, password),
      adminRequest<AdminStats>("/api/admin/stats", password),
    ])
      .then(([complaintResult, statsResult]) => {
        if (!active) return;
        setComplaints(complaintResult.complaints);
        setStats(statsResult);
      })
      .catch((requestError: unknown) => {
        if (active) setError(requestError instanceof Error ? requestError.message : "Unable to load complaints.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [department, password, reload, search, status]);

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoginError("");
    try {
      await adminRequest<AdminStats>("/api/admin/stats", loginValue);
      setPassword(loginValue);
      setLoginValue("");
    } catch (requestError) {
      setLoginError(requestError instanceof Error ? requestError.message : "Unable to sign in.");
    }
  }

  async function updateComplaint(id: number, updates: Partial<Pick<Complaint, "status" | "department">>) {
    setError("");
    try {
      await adminRequest<{ complaint: Complaint }>(`/api/admin/complaints/${id}`, password, {
        method: "PATCH",
        body: JSON.stringify(updates),
      });
      setReload((value) => value + 1);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Unable to update complaint.");
    }
  }

  async function deleteComplaint(complaint: Complaint) {
    if (!window.confirm(`Delete ticket ${complaint.ticket_id}? This cannot be undone.`)) return;
    setError("");
    try {
      await adminRequest<void>(`/api/admin/complaints/${complaint.id}`, password, { method: "DELETE" });
      setReload((value) => value + 1);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Unable to delete complaint.");
    }
  }

  if (!password) {
    return (
      <main className="grid min-h-screen place-items-center bg-slate-50 px-4 dark:bg-[#171717]">
        <form className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-7 shadow-sm dark:border-slate-700 dark:bg-[#242424]" onSubmit={(event) => void signIn(event)}>
          <a className="text-sm font-medium text-slate-500 hover:text-slate-900 dark:hover:text-white" href="/">← Student chat</a>
          <h1 className="mt-5 text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">Admin sign in</h1>
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">Enter the college administrator password to view complaint records.</p>
          <label className="mt-6 block text-sm font-medium text-slate-700 dark:text-slate-200" htmlFor="admin-password">Admin password</label>
          <input id="admin-password" className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-slate-400 dark:border-slate-700 dark:bg-[#2f2f2f] dark:text-white" type="password" autoComplete="current-password" value={loginValue} onChange={(event) => setLoginValue(event.target.value)} required />
          {loginError && <p className="mt-3 text-sm text-rose-600" role="alert">{loginError}</p>}
          <button className="mt-5 w-full rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-700 dark:bg-white dark:text-slate-900" type="submit">Sign in</button>
        </form>
      </main>
    );
  }

  const departments = stats?.departments.map((item) => item.department) ?? [];
  const departmentOptions = [...new Set(["College Security", "Water Supply", "Building & Maintenance", ...departments])];

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-6 text-slate-900 dark:bg-[#171717] dark:text-slate-100 sm:px-7 lg:px-10">
      <div className="mx-auto max-w-7xl">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-400">Campus Support</p>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">Complaint dashboard</h1>
          </div>
          <div className="flex items-center gap-2">
            <a className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium hover:bg-slate-100 dark:border-slate-700 dark:bg-[#242424] dark:hover:bg-[#303030]" href="/">Student chat</a>
            <button className="rounded-lg px-3 py-2 text-sm text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-800" type="button" onClick={() => setPassword("")}>Sign out</button>
          </div>
        </header>

        {error && <p className="mt-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200" role="alert">{error}</p>}

        <section className="mt-7 grid grid-cols-2 gap-3 lg:grid-cols-4" aria-label="Complaint summary">
          {[
            ["Total Complaints", stats?.total ?? 0],
            ["Pending", stats?.pending ?? 0],
            ["In Progress", stats?.in_progress ?? 0],
            ["Resolved", stats?.resolved ?? 0],
          ].map(([label, count]) => (
            <article key={label} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-[#242424] sm:p-5">
              <p className="text-sm text-slate-500 dark:text-slate-400">{label}</p>
              <p className="mt-2 text-3xl font-semibold tracking-tight">{count}</p>
            </article>
          ))}
        </section>

        <section className="mt-7 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-[#242424] sm:p-5">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap gap-2" aria-label="Filter by department">
              <button className={`rounded-full px-3 py-1.5 text-xs font-medium ${department === "" ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900" : "bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-200"}`} type="button" onClick={() => setDepartment("")}>All</button>
              {departmentOptions.map((option) => (
                <button key={option} className={`rounded-full px-3 py-1.5 text-xs font-medium ${department === option ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900" : "bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-200"}`} type="button" onClick={() => setDepartment(option)}>{option}</button>
              ))}
            </div>
            <div className="flex flex-wrap gap-2">
              <input aria-label="Search complaints" className="min-w-52 flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-slate-400 dark:border-slate-700 dark:bg-[#2f2f2f]" placeholder="Search tickets, summary, location" value={search} onChange={(event) => setSearch(event.target.value)} />
              <select aria-label="Filter by status" className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-[#2f2f2f]" value={status} onChange={(event) => setStatus(event.target.value)}>
                <option value="">All statuses</option>
                {statuses.map((item) => <option key={item} value={item}>{item}</option>)}
              </select>
            </div>
          </div>

          <div className="admin-table-glow mt-5 overflow-x-auto">
            <table className="w-full min-w-[980px] text-left text-sm">
              <thead className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-400 dark:border-slate-700">
                <tr>
                  <th className="px-3 py-3 font-semibold">Ticket</th>
                  <th className="px-3 py-3 font-semibold">Summary / Details</th>
                  <th className="px-3 py-3 font-semibold">Department</th>
                  <th className="px-3 py-3 font-semibold">Priority</th>
                  <th className="px-3 py-3 font-semibold">Location</th>
                  <th className="px-3 py-3 font-semibold">Date</th>
                  <th className="px-3 py-3 font-semibold">Status</th>
                  <th className="px-3 py-3 font-semibold"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {complaints.map((complaint) => (
                  <tr key={complaint.id} className="align-top">
                    <td className="whitespace-nowrap px-3 py-4 font-semibold">{complaint.ticket_id}<p className="mt-1 text-xs font-normal text-slate-400">{complaint.student_name}</p></td>
                    <td className="max-w-sm px-3 py-4"><p className="font-medium">{complaint.summary}</p><p className="mt-1 line-clamp-2 text-xs leading-5 text-slate-500 dark:text-slate-400">{complaint.original_message}</p></td>
                    <td className="px-3 py-4"><select aria-label={`Department for ${complaint.ticket_id}`} className="max-w-48 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-[#2f2f2f]" value={complaint.department} onChange={(event) => void updateComplaint(complaint.id, { department: event.target.value })}><option value={complaint.department}>{complaint.department}</option>{departmentOptions.filter((item) => item !== complaint.department).map((item) => <option key={item} value={item}>{item}</option>)}</select></td>
                    <td className="px-3 py-4"><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${priorityStyle(complaint.priority)}`}>{complaint.priority}</span></td>
                    <td className="px-3 py-4 text-slate-600 dark:text-slate-300">{complaint.location}</td>
                    <td className="whitespace-nowrap px-3 py-4 text-xs text-slate-500">{formatDate(complaint.created_at)}</td>
                    <td className="px-3 py-4"><select aria-label={`Status for ${complaint.ticket_id}`} className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-[#2f2f2f]" value={complaint.status} onChange={(event) => void updateComplaint(complaint.id, { status: event.target.value as ComplaintStatus })}>{statuses.map((item) => <option key={item} value={item}>{item}</option>)}</select></td>
                    <td className="px-3 py-4"><button className="text-xs font-medium text-rose-600 hover:underline dark:text-rose-300" type="button" onClick={() => void deleteComplaint(complaint)}>Delete</button></td>
                  </tr>
                ))}
                {!loading && complaints.length === 0 && <tr><td className="px-3 py-10 text-center text-slate-500" colSpan={8}>No complaints match these filters.</td></tr>}
              </tbody>
            </table>
            {loading && <p className="py-4 text-center text-sm text-slate-400" role="status">Loading complaints…</p>}
          </div>
        </section>
      </div>
    </main>
  );
}
