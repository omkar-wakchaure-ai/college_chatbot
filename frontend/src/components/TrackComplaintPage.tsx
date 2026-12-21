import { Search } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import type { AuthSession, TrackingComplaint } from "../types";

interface TrackComplaintPageProps {
  session: AuthSession;
}

function formatDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

function priorityStyle(priority: string): string {
  if (priority === "Urgent") return "tracking-urgent";
  if (priority === "High") return "tracking-high";
  if (priority === "Medium") return "tracking-medium";
  return "tracking-low";
}

export function TrackComplaintPage({ session }: TrackComplaintPageProps) {
  const [ticketId, setTicketId] = useState("");
  const [result, setResult] = useState<TrackingComplaint | null>(null);
  const [myComplaints, setMyComplaints] = useState<TrackingComplaint[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let active = true;
    fetch("/api/complaints/my", { headers: { Authorization: `Bearer ${session.token}` } })
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok) throw new Error(body.error || "Unable to load complaints.");
        if (active) setMyComplaints(body.complaints as TrackingComplaint[]);
      })
      .catch((requestError: unknown) => {
        if (active) setError(requestError instanceof Error ? requestError.message : "Unable to load complaints.");
      });
    return () => { active = false; };
  }, [session.token]);

  async function track(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setResult(null);
    setLoading(true);
    try {
      const response = await fetch(`/api/complaints/track/${encodeURIComponent(ticketId.trim())}`);
      const body = await response.json();
      if (response.status === 404) {
        setError("No complaint found with that Ticket ID.");
      } else if (!response.ok) {
        throw new Error(body.error || "Unable to track complaint.");
      } else {
        setResult(body.complaint as TrackingComplaint);
      }
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Unable to track complaint.");
    } finally {
      setLoading(false);
    }
  }

  function selectTicket(id: string) {
    setTicketId(id);
  }

  const steps = ["Pending", "In Progress", "Resolved"];
  const currentStep = result?.status === "Resolved" ? 2 : result?.status === "In Progress" ? 1 : result?.status === "Rejected" ? -1 : 0;

  return (
    <section className="tracking-page">
      <div className="tracking-heading">
        <p className="eyebrow">Complaint tracking</p>
        <h1>Track a complaint</h1>
      </div>
      <form className="tracking-search" onSubmit={(event) => void track(event)}>
        <Search size={18} />
        <input aria-label="Ticket ID" value={ticketId} onChange={(event) => setTicketId(event.target.value.toUpperCase())} placeholder="Enter Ticket ID (e.g. CMP-212447)" />
        <button type="submit" disabled={loading || !ticketId.trim()}>{loading ? "Tracking..." : "Track"}</button>
      </form>
      {error && <p className="tracking-error" role="alert">{error}</p>}
      {result && (
        <article className="tracking-result">
          <div className="tracking-result-top">
            <div><span>Ticket ID</span><strong>{result.ticket_id}</strong></div>
            <div className="tracking-badges">
              <span className="tracking-department">{result.department}</span>
              <span className={priorityStyle(result.priority)}>{result.priority}</span>
              <span className="tracking-status">{result.status}</span>
            </div>
          </div>
          <p className="tracking-summary">{result.summary}</p>
          <div className="tracking-meta"><span>{result.location}</span><span>Submitted {formatDate(result.created_at)}</span></div>
          {result.status !== "Rejected" && (
            <div className="status-stepper" aria-label={`Complaint status: ${result.status}`}>
              {steps.map((step, index) => (
                <div className={index <= currentStep ? "step-active" : ""} key={step}>
                  <span className="step-dot">{index <= currentStep ? "✓" : ""}</span>
                  <span className="step-label">{step}</span>
                </div>
              ))}
            </div>
          )}
        </article>
      )}
      <div className="my-complaints">
        <h2>My Complaints</h2>
        {myComplaints.length === 0 ? (
          <p className="tracking-empty">You have not submitted any complaints yet.</p>
        ) : (
          <div className="my-complaint-list">
            {myComplaints.map((complaint) => (
              <button type="button" key={complaint.ticket_id} onClick={() => selectTicket(complaint.ticket_id)}>
                <span><strong>{complaint.ticket_id}</strong><small>{complaint.summary}</small></span>
                <span className="tracking-status">{complaint.status}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
