import { Menu, MessageCircle, Sparkles } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { ChatComposer } from "./components/ChatComposer";
import { ChatMessage } from "./components/ChatMessage";
import { Sidebar } from "./components/Sidebar";
import { TranslatorPage } from "./components/TranslatorPage";
import { AdminDashboard } from "./components/AdminDashboard";
import { sendChatMessage } from "./services/chat";
import type { ChatMessage as ChatMessageType, Complaint, Conversation } from "./types";

const conversationsStorageKey = "omkar-ai-conversations";
const activeConversationStorageKey = "omkar-ai-active-conversation";
const themeStorageKey = "omkar-ai-theme";

function isChatMessage(value: unknown): value is ChatMessageType {
  if (typeof value !== "object" || value === null) return false;
  const message = value as Record<string, unknown>;
  return (
    typeof message.id === "string" &&
    (message.role === "user" || message.role === "assistant") &&
    typeof message.content === "string" &&
    typeof message.createdAt === "string" &&
    (message.responseId === undefined || typeof message.responseId === "string") &&
    (message.complaint === undefined || isComplaint(message.complaint))
  );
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

function isConversation(value: unknown): value is Conversation {
  if (typeof value !== "object" || value === null) return false;
  const conversation = value as Record<string, unknown>;
  return (
    typeof conversation.id === "string" &&
    typeof conversation.title === "string" &&
    typeof conversation.updatedAt === "string" &&
    Array.isArray(conversation.messages) &&
    conversation.messages.every(isChatMessage)
  );
}

function loadConversations(): Conversation[] {
  try {
    const stored = window.localStorage.getItem(conversationsStorageKey);
    if (!stored) return [];
    const parsed: unknown = JSON.parse(stored);
    return Array.isArray(parsed) ? parsed.filter(isConversation) : [];
  } catch (error) {
    console.warn("Could not read saved conversations:", error);
    return [];
  }
}

function readStorage(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch (error) {
    console.warn("Could not read local settings:", error);
    return null;
  }
}

function makeId(): string {
  return globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function makeMessage(
  role: ChatMessageType["role"],
  content: string,
  complaint?: Complaint,
): ChatMessageType {
  return {
    id: makeId(),
    role,
    content,
    createdAt: new Date().toISOString(),
    ...(complaint ? { complaint } : {}),
  };
}

function getTitle(message: string): string {
  const title = message.replace(/\s+/g, " ").trim();
  return title.length > 42 ? `${title.slice(0, 42).trimEnd()}…` : title || "New chat";
}

export default function App() {
  if (window.location.pathname === "/admin") return <AdminDashboard />;

  const [conversations, setConversations] = useState<Conversation[]>(loadConversations);
  const [activeId, setActiveId] = useState<string | null>(() => readStorage(activeConversationStorageKey));
  const [activeView, setActiveView] = useState<"chat" | "translator">("chat");
  const [inputValue, setInputValue] = useState("");
  const [pendingConversationId, setPendingConversationId] = useState<string | null>(null);
  const [error, setError] = useState<{ conversationId: string; message: string } | null>(null);
  const [storageWarning, setStorageWarning] = useState("");
  const [darkMode, setDarkMode] = useState(() => readStorage(themeStorageKey) === "dark");
  const [studentName, setStudentName] = useState("");
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const threadEndRef = useRef<HTMLDivElement>(null);
  const requestInFlightRef = useRef(false);

  const activeConversation = useMemo(
    () => conversations.find((conversation) => conversation.id === activeId) ?? null,
    [activeId, conversations],
  );
  const messages = activeConversation?.messages ?? [];
  const isPending = pendingConversationId === activeId;

  useEffect(() => {
    try {
      window.localStorage.setItem(conversationsStorageKey, JSON.stringify(conversations));
      if (activeId) window.localStorage.setItem(activeConversationStorageKey, activeId);
      else window.localStorage.removeItem(activeConversationStorageKey);
      setStorageWarning("");
    } catch (storageError) {
      console.error("Could not save chat history:", storageError);
      setStorageWarning("Chat history could not be saved in this browser.");
    }
  }, [activeId, conversations]);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", darkMode);
    try {
      window.localStorage.setItem(themeStorageKey, darkMode ? "dark" : "light");
    } catch (storageError) {
      console.error("Could not save theme setting:", storageError);
    }
  }, [darkMode]);

  useEffect(() => {
    if (activeId && !conversations.some((conversation) => conversation.id === activeId)) {
      setActiveId(conversations[0]?.id ?? null);
    }
  }, [activeId, conversations]);

  useEffect(() => {
    threadEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [activeId, messages.length, pendingConversationId]);

  function updateConversation(id: string, update: (conversation: Conversation) => Conversation) {
    setConversations((current) =>
      current.map((conversation) => (conversation.id === id ? update(conversation) : conversation)),
    );
  }

  function createNewChat() {
    const conversation: Conversation = {
      id: makeId(),
      title: "New chat",
      messages: [],
      updatedAt: new Date().toISOString(),
    };
    setConversations((current) => [conversation, ...current]);
    setActiveId(conversation.id);
    setActiveView("chat");
    setInputValue("");
    setError(null);
  }

  function selectConversation(id: string) {
    setActiveId(id);
    setActiveView("chat");
    setInputValue("");
    setError(null);
  }

  function deleteConversation(id: string) {
    const remaining = conversations.filter((conversation) => conversation.id !== id);
    setConversations(remaining);
    if (activeId === id) setActiveId(remaining[0]?.id ?? null);
    if (error?.conversationId === id) setError(null);
  }

  async function sendMessage(rawMessage = inputValue) {
    const messageText = rawMessage.trim();
    if (!messageText || requestInFlightRef.current) return;

    let conversation = conversations.find((item) => item.id === activeId);
    if (!conversation) {
      conversation = {
        id: makeId(),
        title: getTitle(messageText),
        messages: [],
        updatedAt: new Date().toISOString(),
      };
      setActiveId(conversation.id);
    }

    const userMessage = makeMessage("user", messageText);
    const updatedMessages = [...conversation.messages, userMessage];
    setConversations((current) => [
      { ...conversation!, title: conversation!.messages.length ? conversation!.title : getTitle(messageText), messages: updatedMessages, updatedAt: new Date().toISOString() },
      ...current.filter((item) => item.id !== conversation!.id),
    ]);
    setInputValue("");
    setError(null);
    setPendingConversationId(conversation.id);
    requestInFlightRef.current = true;

    try {
      const result = await sendChatMessage(messageText, studentName.trim());
      const assistantMessage = makeMessage("assistant", result.reply, result.complaint ?? undefined);
      updateConversation(conversation.id, (current) => ({
        ...current,
        messages: [...current.messages, assistantMessage],
        updatedAt: new Date().toISOString(),
      }));
    } catch (requestError) {
      setError({
        conversationId: conversation.id,
        message:
          requestError instanceof Error
            ? requestError.message
            : "Unable to get a response. Please try again.",
      });
    } finally {
      requestInFlightRef.current = false;
      setPendingConversationId(null);
    }
  }

  const visibleError = error?.conversationId === activeId ? error.message : null;

  return (
    <div className="app-shell">
      <Sidebar
        conversations={conversations}
        activeId={activeView === "chat" ? activeId : null}
        activeView={activeView}
        collapsed={collapsed}
        mobileOpen={mobileOpen}
        darkMode={darkMode}
        onNewChat={createNewChat}
        onOpenTranslator={() => setActiveView("translator")}
        onSelect={selectConversation}
        onDelete={deleteConversation}
        onToggleCollapsed={() => setCollapsed((value) => !value)}
        onToggleMobile={() => setMobileOpen((value) => !value)}
        onToggleTheme={() => setDarkMode((value) => !value)}
      />

      <main className="chat-main">
        <header className="mobile-header">
          <button className="icon-button md:hidden" type="button" aria-label="Open navigation" onClick={() => setMobileOpen(true)}>
            <Menu size={20} />
          </button>
          <span className="font-semibold tracking-tight">
            {activeView === "translator" ? "English → Marathi" : "Campus Support"}
          </span>
          <nav className="flex items-center gap-2 text-sm" aria-label="Main navigation">
            <a className="rounded-lg px-3 py-2 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800" href="/">Student Chat</a>
            <a className="rounded-lg bg-slate-900 px-3 py-2 font-medium text-white dark:bg-white dark:text-slate-900" href="/admin">Admin</a>
          </nav>
        </header>

        <div className="chat-scroll-area">
          {activeView === "translator" ? (
            <TranslatorPage />
          ) : !messages.length ? (
            <section className="welcome-screen">
              <div className="welcome-mark">
                <MessageCircle size={25} strokeWidth={1.8} />
              </div>
              <h1>What can I help you with?</h1>
              <p>Ask anything. Learn something new.</p>
              <div className="suggestion-grid">
                {[
                  "There is no water in my hostel bathroom",
                  "The lights in Lab 3 are not working",
                  "Report a broken lock at the main gate",
                  "The campus Wi-Fi is down",
                ].map((suggestion) => (
                  <button
                    className="suggestion-card"
                    key={suggestion}
                    type="button"
                    disabled={Boolean(pendingConversationId)}
                    onClick={() => void sendMessage(suggestion)}
                  >
                    <Sparkles size={15} />
                    <span>{suggestion}</span>
                  </button>
                ))}
              </div>
            </section>
          ) : (
            <section className="conversation-thread" aria-label="Conversation">
                        {messages.map((message) => (
                <ChatMessage
                  key={message.id}
                  message={message}
                />
              ))}
              {isPending && (
                <div className="typing-indicator" role="status" aria-label="Omkar AI is thinking">
                  <span className="assistant-avatar">
                    <span className="grid h-full w-full place-items-center rounded-full bg-slate-900 text-[11px] font-bold text-white dark:bg-slate-100 dark:text-slate-900">O</span>
                  </span>
                  <span className="typing-dots"><i /><i /><i /></span>
                </div>
              )}
              {visibleError && (
                <div className="error-banner" role="alert">
                  <span>{visibleError}</span>
                  <button type="button" onClick={() => setError(null)} aria-label="Dismiss error">Dismiss</button>
                </div>
              )}
              <div ref={threadEndRef} />
            </section>
          )}
        </div>

        {activeView === "chat" && (
          <div className="composer-area">
            {!messages.length && visibleError && <p className="error-banner mx-auto mb-3 max-w-3xl" role="alert">{visibleError}</p>}
            {storageWarning && <p className="storage-warning mx-auto mb-2 max-w-3xl" role="status">{storageWarning}</p>}
            <label className="mx-auto mb-2 flex max-w-3xl items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              Your name (optional)
              <input
                className="w-48 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm text-slate-800 outline-none focus:border-slate-400 dark:border-slate-700 dark:bg-[#2f2f2f] dark:text-slate-100"
                maxLength={100}
                placeholder="Anonymous"
                value={studentName}
                onChange={(event) => setStudentName(event.target.value)}
              />
            </label>
            <ChatComposer
              value={inputValue}
              disabled={Boolean(pendingConversationId)}
              onChange={setInputValue}
              onSend={() => void sendMessage()}
            />
            <p className="composer-disclaimer">Omkar AI can make mistakes. Check important information.</p>
          </div>
        )}
      </main>
    </div>
  );
}
