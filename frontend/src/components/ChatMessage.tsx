import { Check, Copy, UserRound } from "lucide-react";
import { lazy, Suspense, useState } from "react";
import type { ChatMessage as ChatMessageType } from "../types";

const MarkdownContent = lazy(() => import("./MarkdownContent"));

interface ChatMessageProps {
  message: ChatMessageType;
}

function formatTime(dateString: string): string {
  const date = new Date(dateString);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" }).format(date);
}

export function ChatMessage({ message }: ChatMessageProps) {
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState(false);
  const isUser = message.role === "user";

  async function copyMessage() {
    try {
      await navigator.clipboard.writeText(message.content);
      setCopied(true);
      setCopyError(false);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopyError(true);
      window.setTimeout(() => setCopyError(false), 2200);
    }
  }

  return (
    <article className={`message-row animate-fade-in ${isUser ? "message-row-user" : ""}`}>
      {!isUser && (
        <div className="assistant-avatar">
          <span className="grid h-full w-full place-items-center rounded-full bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900">
            <span className="text-[11px] font-bold">O</span>
          </span>
        </div>
      )}
      <div className={`message-column ${isUser ? "message-column-user" : ""}`}>
        <div className={`message-meta ${isUser ? "justify-end" : ""}`}>
          <span className="font-semibold text-slate-800 dark:text-slate-100">{isUser ? "You" : "Omkar AI"}</span>
          <time className="text-[11px] text-slate-400" dateTime={message.createdAt}>{formatTime(message.createdAt)}</time>
        </div>
        <div className={`message-content ${isUser ? "user-bubble" : "assistant-copy"}`}>
          {isUser ? (
            <p className="whitespace-pre-wrap">{message.content}</p>
          ) : (
            <Suspense fallback={<p className="text-sm text-slate-400">Rendering response…</p>}>
              <MarkdownContent content={message.content} />
            </Suspense>
          )}
        </div>
        {!isUser && message.complaint && (
          <section className="mt-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-[#292929]" aria-label="Complaint ticket confirmation">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-semibold text-slate-900 dark:text-white">Complaint received</span>
              <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700 dark:bg-slate-700 dark:text-slate-100">{message.complaint.ticket_id}</span>
            </div>
            <p className="mt-2 text-sm font-medium text-slate-800 dark:text-slate-100">{message.complaint.summary}</p>
            <div className="mt-3 flex flex-wrap gap-2 text-xs">
              <span className="rounded-full bg-blue-50 px-2.5 py-1 font-medium text-blue-700 dark:bg-blue-950/50 dark:text-blue-200">{message.complaint.department}</span>
              <span className={`rounded-full px-2.5 py-1 font-semibold ${message.complaint.priority === "Urgent" || message.complaint.priority === "High" ? "bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-200" : "bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-200"}`}>{message.complaint.priority}</span>
              <span className="rounded-full bg-slate-100 px-2.5 py-1 text-slate-600 dark:bg-slate-700 dark:text-slate-300">{message.complaint.location}</span>
              <span className="rounded-full bg-emerald-50 px-2.5 py-1 font-medium text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-200">Status: Pending</span>
            </div>
          </section>
        )}
        {!isUser && (
          <div className="message-actions">
            <button className="message-action" type="button" title="Copy response" aria-label="Copy response" onClick={copyMessage}>
              {copied ? <Check size={14} /> : <Copy size={14} />}
              <span>{copied ? "Copied" : copyError ? "Copy failed" : ""}</span>
            </button>
          </div>
        )}
      </div>
      {isUser && (
        <div className="user-avatar">
          <UserRound size={17} />
        </div>
      )}
    </article>
  );
}
