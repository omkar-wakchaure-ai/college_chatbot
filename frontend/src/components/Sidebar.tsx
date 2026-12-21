import {
  Bot,
  ChevronLeft,
  ChevronRight,
  MessageSquarePlus,
  Moon,
  Sun,
  Trash2,
  X,
  LogOut,
  Search,
} from "lucide-react";
import type { Conversation, StudentProfile } from "../types";

interface SidebarProps {
  conversations: Conversation[];
  activeId: string | null;
  activeView: "chat" | "tracking";
  profile: StudentProfile;
  collapsed: boolean;
  mobileOpen: boolean;
  darkMode: boolean;
  onNewChat: () => void;
  onSelect: (id: string) => void;
  onDelete: (id: string) => void;
  onToggleCollapsed: () => void;
  onToggleMobile: () => void;
  onToggleTheme: () => void;
  onSignOut: () => void;
  onOpenTracking: () => void;
}

export function Sidebar({
  conversations,
  activeId,
  activeView,
  collapsed,
  mobileOpen,
  darkMode,
  onNewChat,
  onSelect,
  onDelete,
  onToggleCollapsed,
  onToggleMobile,
  onToggleTheme,
  onSignOut,
  onOpenTracking,
  profile,
}: SidebarProps) {
  return (
    <>
      {mobileOpen && (
        <button
          className="fixed inset-0 z-30 bg-black/40 md:hidden"
          aria-label="Close navigation"
          type="button"
          onClick={onToggleMobile}
        />
      )}
      <aside
        className={`sidebar-panel fixed inset-y-0 left-0 z-40 flex w-[280px] flex-col transition-[width,transform] duration-200 md:relative md:z-10 md:translate-x-0 ${
          mobileOpen ? "translate-x-0" : "-translate-x-full md:translate-x-0"
        } ${
          collapsed ? "md:w-[76px]" : "md:w-[280px]"
        }`}
      >
        <div className={`flex h-[72px] items-center ${collapsed ? "justify-center px-3" : "justify-between px-5"}`}>
          <div className="flex items-center gap-3 overflow-hidden">
            <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-slate-900 text-white dark:bg-white dark:text-slate-950">
              <Bot size={19} />
            </div>
            {!collapsed && <span className="whitespace-nowrap text-[15px] font-semibold tracking-tight">Omkar AI</span>}
          </div>
          <button
            className="icon-button hidden md:grid"
            type="button"
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            onClick={onToggleCollapsed}
          >
            {collapsed ? <ChevronRight size={17} /> : <ChevronLeft size={17} />}
          </button>
          <button className="icon-button md:hidden" type="button" aria-label="Close sidebar" onClick={onToggleMobile}>
            <X size={18} />
          </button>
        </div>

        <div className={`px-3 ${collapsed ? "px-3" : "px-4"}`}>
          <button
            className={`new-chat-button ${collapsed ? "justify-center px-0" : ""}`}
            type="button"
            title="New chat"
            onClick={() => {
              onNewChat();
              if (mobileOpen) onToggleMobile();
            }}
          >
            <MessageSquarePlus size={18} />
            {!collapsed && <span>New chat</span>}
          </button>
          <button
            className={`tracking-nav ${activeView === "tracking" ? "tracking-nav-active" : ""} ${
              collapsed ? "justify-center px-0" : ""
            }`}
            type="button"
            title="Track complaint"
            aria-current={activeView === "tracking" ? "page" : undefined}
            onClick={() => {
              onOpenTracking();
              if (mobileOpen) onToggleMobile();
            }}
          >
            <Search size={18} />
            {!collapsed && <span>Track Complaint</span>}
          </button>
        </div>

        {!collapsed && (
          <div className="mb-2 mt-7 px-5 text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400">
            Recent
          </div>
        )}
        <nav className="custom-scrollbar flex-1 space-y-1 overflow-y-auto px-3 pb-4 pt-3" aria-label="Chat history">
          {conversations.map((conversation) => (
            <div
              className={`history-row group ${activeId === conversation.id ? "history-row-active" : ""} ${
                collapsed ? "justify-center" : ""
              }`}
              key={conversation.id}
            >
              <button
                className={`flex min-w-0 flex-1 items-center gap-3 overflow-hidden text-left ${
                  collapsed ? "justify-center" : ""
                }`}
                type="button"
                title={conversation.title}
                onClick={() => {
                  onSelect(conversation.id);
                  if (mobileOpen) onToggleMobile();
                }}
              >
                <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-white/70 text-slate-500 dark:bg-slate-700 dark:text-slate-300">
                  <Bot size={14} />
                </span>
                {!collapsed && <span className="truncate text-[13px]">{conversation.title || "New chat"}</span>}
              </button>
              {!collapsed && (
                <button
                  className="history-delete"
                  type="button"
                  title="Delete conversation"
                  aria-label={`Delete ${conversation.title || "conversation"}`}
                  onClick={() => onDelete(conversation.id)}
                >
                  <Trash2 size={14} />
                </button>
              )}
              {collapsed && (
                <button
                  className="history-delete history-delete-collapsed"
                  type="button"
                  title="Delete conversation"
                  aria-label={`Delete ${conversation.title || "conversation"}`}
                  onClick={() => onDelete(conversation.id)}
                >
                  <Trash2 size={14} />
                </button>
              )}
            </div>
          ))}
          {conversations.length === 0 && !collapsed && (
            <p className="px-3 py-2 text-xs leading-5 text-slate-400">Your conversations will appear here.</p>
          )}
        </nav>

        <div className="border-t border-slate-200/70 p-3 dark:border-slate-700/80">
          <div className={`profile-row ${collapsed ? "justify-center px-0" : ""}`}>
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-slate-900 text-xs font-semibold text-white dark:bg-white dark:text-slate-900">
              {profile.fullName.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toUpperCase()}
            </span>
            {!collapsed && (
              <>
                <span className="min-w-0 flex-1 text-left">
                  <span className="block truncate text-[13px] font-medium">{profile.fullName}</span>
                  <span className="block text-[11px] text-slate-400">{profile.prn}</span>
                </span>
                <button className="icon-button h-8 w-8" type="button" onClick={onToggleTheme} title={darkMode ? "Switch to light mode" : "Switch to dark mode"} aria-label={darkMode ? "Switch to light mode" : "Switch to dark mode"}>
                  {darkMode ? <Sun size={16} /> : <Moon size={16} />}
                </button>
                <button className="sidebar-signout" type="button" onClick={onSignOut} title="Sign out" aria-label="Sign out">
                  <LogOut size={16} /><span>Sign out</span>
                </button>
              </>
            )}
            {collapsed && (
              <button className="icon-button h-8 w-8" type="button" onClick={onSignOut} title="Sign out" aria-label="Sign out"><LogOut size={16} /></button>
            )}
          </div>
        </div>
      </aside>
    </>
  );
}
