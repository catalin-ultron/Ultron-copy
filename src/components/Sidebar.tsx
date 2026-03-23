"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { Trash2, Pencil } from "lucide-react";
import {
  FolderKanban,
  Plus,
  Menu,
  X,
  ChevronsLeft,
  ChevronsRight,
} from "lucide-react";

interface ConversationItem {
  id: string;
  title: string | null;
  department?: string;
  updated_at: string;
}

const navItems = [
  { href: "/dashboard/chat", label: "Projects", icon: FolderKanban },
];

export default function Sidebar() {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);

  // Session list state (synced from chat page via events)
  const [sessions, setSessions] = useState<ConversationItem[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editValue, setEditValue] = useState("");
  const editInputRef = useRef<HTMLInputElement>(null);
  const isOnChat = pathname.startsWith("/dashboard/chat");

  // Listen for session data from chat page
  useEffect(() => {
    function onChatSessions(e: Event) {
      const { conversations, activeConversation } = (e as CustomEvent).detail;
      setSessions(conversations || []);
      setActiveSessionId(activeConversation);
    }
    window.addEventListener("ultron:chat-sessions", onChatSessions);
    return () => window.removeEventListener("ultron:chat-sessions", onChatSessions);
  }, []);

  const dispatchAction = useCallback((action: string, id?: string, extra?: string) => {
    window.dispatchEvent(new CustomEvent("ultron:sidebar-action", { detail: { action, id, department: extra, title: extra } }));
  }, []);

  const startRename = useCallback((id: string, currentTitle: string) => {
    setEditingId(id);
    setEditValue(currentTitle || "New session");
    setTimeout(() => editInputRef.current?.select(), 0);
  }, []);

  const confirmRename = useCallback(() => {
    if (editingId && editValue.trim()) {
      dispatchAction("rename", editingId, editValue.trim());
      setSessions(prev => prev.map(s => s.id === editingId ? { ...s, title: editValue.trim() } : s));
    }
    setEditingId(null);
    setEditValue("");
  }, [editingId, editValue, dispatchAction]);

  const cancelRename = useCallback(() => {
    setEditingId(null);
    setEditValue("");
  }, []);

  const isActive = (href: string) => {
    if (href === "/dashboard") {
      return pathname === "/dashboard" || pathname.startsWith("/dashboard/mission-control");
    }
    return pathname.startsWith(href);
  };

  const commandCenterActive = isActive("/dashboard") && !pathname.startsWith("/dashboard/chat") && !pathname.startsWith("/dashboard/agents") && !pathname.startsWith("/dashboard/settings") && !pathname.startsWith("/dashboard/leads") && !pathname.startsWith("/dashboard/memory") && !pathname.startsWith("/dashboard/integrations") && !pathname.startsWith("/dashboard/content") && !pathname.startsWith("/dashboard/deals") && !pathname.startsWith("/dashboard/deployments");

  /* ─── Expanded sidebar content ─── */
  const expandedContent = (
    <div className="flex flex-col h-full">
      {/* Logo */}
      <div className="flex items-center gap-2.5 px-5 pt-6 pb-5">
        <Image src="/logo.png" alt="Ultron" width={28} height={28} className="flex-shrink-0" />
        <span className="text-sm font-heading font-semibold text-white tracking-wide">
          Ultron
        </span>
        <button
          onClick={() => setCollapsed(true)}
          className="flex-shrink-0 hidden lg:flex items-center justify-center w-6 h-6 rounded-md hover:bg-[rgba(255,255,255,0.06)] transition-colors ml-auto"
          title="Collapse sidebar"
        >
          <ChevronsLeft className="w-3.5 h-3.5 text-[rgba(255,255,255,0.3)] hover:text-[rgba(255,255,255,0.6)]" />
        </button>
      </div>

      {/* New session */}
      <div className="px-3 pb-4">
        {isOnChat ? (
          <button
            onClick={() => dispatchAction("new")}
            className="w-full flex items-center gap-2 text-[13px] font-medium py-2 px-3 rounded-lg text-white hover:bg-[rgba(255,255,255,0.04)] transition-all duration-200"
          >
            <Plus className="w-4 h-4 flex-shrink-0 text-[rgba(255,255,255,0.5)]" />
            New session
          </button>
        ) : (
          <Link
            href="/dashboard/chat?new=1"
            className="w-full flex items-center gap-2 text-[13px] font-medium py-2 px-3 rounded-lg text-white hover:bg-[rgba(255,255,255,0.04)] transition-all duration-200"
            title="New session"
          >
            <Plus className="w-4 h-4 flex-shrink-0 text-[rgba(255,255,255,0.5)]" />
            New session
          </Link>
        )}
      </div>

      {/* Navigation */}
      <nav className="space-y-0.5 px-3">
        {navItems.map((item) => {
          const active = isActive(item.href);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMobileOpen(false)}
              className={cn(
                "flex items-center gap-3 px-3 py-2 rounded-lg text-[13px] transition-all duration-200",
                active
                  ? "text-white font-medium"
                  : "text-[rgba(255,255,255,0.55)] hover:text-[rgba(255,255,255,0.65)]"
              )}
            >
              <Icon className={cn(
                "w-[16px] h-[16px] flex-shrink-0",
                active ? "text-white" : "text-[rgba(255,255,255,0.25)]"
              )} />
              {item.label}
            </Link>
          );
        })}
      </nav>

      {/* Session list — visible when on chat page */}
      {isOnChat && sessions.length > 0 && (
        <div className="mt-3 flex-1 overflow-y-auto px-3 border-t border-[rgba(255,255,255,0.04)] pt-3">
          <div className="px-3 pb-1.5">
            <span className="text-[10px] font-heading text-[rgba(255,255,255,0.3)] uppercase tracking-wider">
              Recent
            </span>
          </div>
          {sessions.map((session) => (
            <div key={session.id} className="group">
              {editingId === session.id ? (
                <div className="flex items-center gap-1 px-2 py-1">
                  <input
                    ref={editInputRef}
                    value={editValue}
                    onChange={(e) => setEditValue(e.target.value)}
                    onKeyDown={(e) => { if (e.key === "Enter") confirmRename(); if (e.key === "Escape") cancelRename(); }}
                    onBlur={confirmRename}
                    className="flex-1 min-w-0 bg-[rgba(255,255,255,0.06)] border border-[rgba(255,255,255,0.15)] rounded-md px-2 py-1 text-[12px] text-white outline-none focus:border-[rgba(255,255,255,0.3)]"
                    autoFocus
                  />
                </div>
              ) : (
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => dispatchAction("select", session.id, session.department)}
                  onDoubleClick={() => startRename(session.id, session.title || "")}
                  onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); dispatchAction("select", session.id, session.department); } }}
                  className={cn(
                    "w-full flex items-center gap-2 px-3 py-1.5 rounded-lg text-[12px] transition-all duration-200 cursor-pointer",
                    activeSessionId === session.id
                      ? "text-white bg-[rgba(255,255,255,0.06)]"
                      : "text-[rgba(255,255,255,0.45)] hover:text-[rgba(255,255,255,0.7)] hover:bg-[rgba(255,255,255,0.03)]"
                  )}
                >
                  <span className="truncate flex-1 text-left">
                    {session.title || "New session"}
                  </span>
                  <button
                    onClick={(e) => { e.stopPropagation(); startRename(session.id, session.title || ""); }}
                    className="opacity-0 group-hover:opacity-100 p-0.5 text-[rgba(255,255,255,0.2)] hover:text-[rgba(255,255,255,0.6)] transition-all flex-shrink-0"
                  >
                    <Pencil className="w-3 h-3" />
                  </button>
                  <button
                    onClick={(e) => { e.stopPropagation(); dispatchAction("delete", session.id); }}
                    className="opacity-0 group-hover:opacity-100 p-0.5 text-[rgba(255,255,255,0.2)] hover:text-[rgba(255,255,255,0.6)] transition-all flex-shrink-0"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Spacer when not on chat */}
      {!isOnChat && <div className="flex-1" />}

      {/* Command Center — bottom power button */}
      <div className="px-3 pb-4 pt-2 mt-auto border-t border-[rgba(255,255,255,0.04)]">
        <Link
          href="/dashboard"
          onClick={() => setMobileOpen(false)}
          className={cn(
            "relative flex items-center gap-3 px-3 py-2.5 rounded-xl text-[13px] font-medium transition-all duration-300 group overflow-hidden",
            commandCenterActive
              ? "text-white border border-[rgba(218,78,36,0.3)]"
              : "text-[rgba(255,255,255,0.65)] hover:text-white border border-[rgba(255,255,255,0.08)] hover:border-[rgba(255,255,255,0.12)]"
          )}
        >
          {/* Subtle gradient background */}
          <div className={cn(
            "absolute inset-0 transition-opacity duration-300",
            commandCenterActive
              ? "opacity-100 bg-gradient-to-r from-[rgba(218,78,36,0.12)] via-[rgba(218,78,36,0.06)] to-transparent"
              : "opacity-0 group-hover:opacity-100 bg-gradient-to-r from-[rgba(255,255,255,0.03)] to-transparent"
          )} />
          {/* Scan line effect when active */}
          {commandCenterActive && (
            <div className="absolute inset-0 overflow-hidden pointer-events-none">
              <div className="absolute inset-x-0 h-px bg-gradient-to-r from-transparent via-[rgba(218,78,36,0.4)] to-transparent animate-pulse" style={{ top: '50%' }} />
            </div>
          )}
          {/* Icon */}
          <div className="relative flex items-center justify-center w-5 h-5 flex-shrink-0">
            <svg viewBox="0 0 24 24" fill="none" className="w-[18px] h-[18px]" strokeLinecap="round" strokeLinejoin="round">
              {/* Outer ring */}
              <circle cx="12" cy="12" r="10" strokeWidth="1" className={cn(
                "transition-colors duration-300",
                commandCenterActive ? "stroke-[#DA4E24]" : "stroke-[rgba(255,255,255,0.15)] group-hover:stroke-[rgba(255,255,255,0.25)]"
              )} />
              {/* Middle ring */}
              <circle cx="12" cy="12" r="6" strokeWidth="1" className={cn(
                "transition-colors duration-300",
                commandCenterActive ? "stroke-[#DA4E24] opacity-70" : "stroke-[rgba(255,255,255,0.1)] group-hover:stroke-[rgba(255,255,255,0.2)]"
              )} />
              {/* Center dot */}
              <circle cx="12" cy="12" r="2" className={cn(
                "transition-colors duration-300",
                commandCenterActive ? "fill-[#DA4E24]" : "fill-[rgba(255,255,255,0.15)] group-hover:fill-[rgba(255,255,255,0.3)]"
              )} />
              {/* Sweep line */}
              <line x1="12" y1="12" x2="12" y2="3" strokeWidth="1.5" className={cn(
                "transition-colors duration-300",
                commandCenterActive ? "stroke-[#DA4E24]" : "stroke-[rgba(255,255,255,0.12)] group-hover:stroke-[rgba(255,255,255,0.2)]"
              )} />
            </svg>
            {/* Live indicator dot */}
            {commandCenterActive && (
              <span className="absolute -top-0.5 -right-0.5 w-1.5 h-1.5 rounded-full bg-[#DA4E24]">
                <span className="absolute inset-0 rounded-full bg-[#DA4E24] animate-ping opacity-75" />
              </span>
            )}
          </div>
          <span className="relative">Command Center</span>
        </Link>
      </div>
    </div>
  );

  /* ─── Collapsed sidebar content (desktop only) ─── */
  const collapsedContent = (
    <div className="flex flex-col items-center h-full py-4 gap-3">
      {/* Expand button */}
      <button
        onClick={() => setCollapsed(false)}
        className="p-2 rounded-lg hover:bg-[rgba(255,255,255,0.06)] transition-colors"
        title="Expand sidebar"
      >
        <ChevronsRight className="w-4 h-4 text-[rgba(255,255,255,0.3)] hover:text-[rgba(255,255,255,0.6)]" />
      </button>

      {/* Spacer */}
      <div className="flex-1" />

      {/* Command Center icon when collapsed */}
      <Link
        href="/dashboard"
        className={cn(
          "p-2 rounded-lg transition-colors mb-2",
          commandCenterActive
            ? "text-[#DA4E24] bg-[rgba(218,78,36,0.1)]"
            : "text-[rgba(255,255,255,0.4)] hover:text-[rgba(255,255,255,0.7)] hover:bg-[rgba(255,255,255,0.06)]"
        )}
        title="Command Center"
      >
        <svg viewBox="0 0 24 24" fill="none" className="w-4 h-4" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="10" strokeWidth="1.5" stroke="currentColor" />
          <circle cx="12" cy="12" r="6" strokeWidth="1" stroke="currentColor" opacity="0.6" />
          <circle cx="12" cy="12" r="2" fill="currentColor" />
          <line x1="12" y1="12" x2="12" y2="3" strokeWidth="1.5" stroke="currentColor" />
        </svg>
      </Link>
    </div>
  );

  return (
    <>
      {/* Mobile hamburger */}
      <button
        onClick={() => setMobileOpen(true)}
        className="lg:hidden fixed top-4 left-4 z-50 p-2 rounded-lg bg-[#0A0A0A] border border-[rgba(255,255,255,0.08)]"
      >
        <Menu className="w-5 h-5 text-white" />
      </button>

      {/* Mobile overlay */}
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 bg-black/60 z-40" onClick={() => setMobileOpen(false)} />
      )}

      {/* Mobile sidebar */}
      <div className={cn(
        "lg:hidden fixed inset-y-0 left-0 z-50 w-56 bg-[#0A0A0A] border-r border-[rgba(255,255,255,0.06)] transform transition-transform duration-300",
        mobileOpen ? "translate-x-0" : "-translate-x-full"
      )}>
        <button onClick={() => setMobileOpen(false)} className="absolute top-5 right-4 p-1 rounded text-[rgba(255,255,255,0.55)] hover:text-white">
          <X className="w-5 h-5" />
        </button>
        {expandedContent}
      </div>

      {/* Desktop sidebar — no hover expand, button-only toggle */}
      <aside
        className={cn(
          "hidden lg:flex flex-col flex-shrink-0 relative transition-all duration-300 ease-in-out",
          collapsed ? "w-10" : "w-52"
        )}
      >
        <div className="absolute inset-0 bg-[#0A0A0A]" />
        <div className="absolute top-0 right-0 bottom-0 w-px bg-[rgba(255,255,255,0.06)]" />
        <div className="relative z-10 flex flex-col h-full overflow-hidden">
          {collapsed ? collapsedContent : expandedContent}
        </div>
      </aside>
    </>
  );
}
