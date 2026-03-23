"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { Trash2 } from "lucide-react";
import {
  FolderKanban,
  Plus,
  User,
  Menu,
  X,
  PanelLeftClose,
  PanelLeftOpen,
  Shield,
  Users,
  Brain,
  Target,
} from "lucide-react";

interface ConversationItem {
  id: string;
  title: string | null;
  department?: string;
  updated_at: string;
}

const navItems = [
  { href: "/dashboard", label: "Command Center", icon: Shield },
  { href: "/dashboard/chat", label: "Projects", icon: FolderKanban },
  { href: "/dashboard/agents", label: "Agents", icon: Users },
  { href: "/dashboard/leads", label: "Leads", icon: Target },
  { href: "/dashboard/memory", label: "Memory", icon: Brain },
];

export default function Sidebar() {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);

  // Session list state (synced from chat page via events)
  const [sessions, setSessions] = useState<ConversationItem[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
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

  const dispatchAction = useCallback((action: string, id?: string, department?: string) => {
    window.dispatchEvent(new CustomEvent("ultron:sidebar-action", { detail: { action, id, department } }));
  }, []);

  const isActive = (href: string) => {
    if (href === "/dashboard") {
      return pathname === "/dashboard" || pathname.startsWith("/dashboard/mission-control");
    }
    return pathname.startsWith(href);
  };

  /* ─── Expanded sidebar content ─── */
  const expandedContent = (
    <div className="flex flex-col h-full">
      {/* Logo */}
      <div className="flex items-center gap-3 px-5 pt-6 pb-5">
        <Image src="/logo.png" alt="Ultron" width={32} height={32} className="flex-shrink-0" />
        <span className="text-base font-heading font-semibold text-white tracking-wide">
          Ultron
        </span>
        <button
          onClick={() => setCollapsed(true)}
          className="flex-shrink-0 hidden lg:block p-1 rounded hover:bg-[rgba(255,255,255,0.06)] transition-colors ml-auto"
          title="Collapse sidebar"
        >
          <PanelLeftClose className="w-4 h-4 text-[rgba(255,255,255,0.3)] hover:text-[rgba(255,255,255,0.6)]" />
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
            <button
              key={session.id}
              onClick={() => dispatchAction("select", session.id, session.department)}
              className={cn(
                "w-full flex items-center gap-2 px-3 py-1.5 rounded-lg text-[12px] transition-all duration-200 group",
                activeSessionId === session.id
                  ? "text-white bg-[rgba(255,255,255,0.06)]"
                  : "text-[rgba(255,255,255,0.45)] hover:text-[rgba(255,255,255,0.7)] hover:bg-[rgba(255,255,255,0.03)]"
              )}
            >
              <span className="truncate flex-1 text-left">
                {session.title || "New session"}
              </span>
              <button
                onClick={(e) => { e.stopPropagation(); dispatchAction("delete", session.id); }}
                className="opacity-0 group-hover:opacity-100 p-0.5 text-[rgba(255,255,255,0.2)] hover:text-[rgba(255,255,255,0.6)] transition-all flex-shrink-0"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </button>
          ))}
        </div>
      )}

      {/* Spacer when not on chat */}
      {!isOnChat && <div className="flex-1" />}

      {/* Bottom */}
      <div className="py-5 space-y-0.5 border-t border-[rgba(255,255,255,0.04)] px-3">
        <Link
          href="/dashboard/settings"
          className="flex items-center gap-3 px-3 py-2 rounded-lg text-[13px] text-[rgba(255,255,255,0.55)] hover:text-[rgba(255,255,255,0.65)] transition-all duration-200"
        >
          <User className="w-[16px] h-[16px] text-[rgba(255,255,255,0.25)]" />
          My account
        </Link>
      </div>
    </div>
  );

  /* ─── Collapsed sidebar content (desktop only) ─── */
  const collapsedContent = (
    <div className="flex flex-col items-center h-full py-4">
      <button
        onClick={() => setCollapsed(false)}
        className="p-2 rounded-lg hover:bg-[rgba(255,255,255,0.06)] transition-colors"
        title="Expand sidebar"
      >
        <PanelLeftOpen className="w-4 h-4 text-[rgba(255,255,255,0.3)] hover:text-[rgba(255,255,255,0.6)]" />
      </button>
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
        "lg:hidden fixed inset-y-0 left-0 z-50 w-60 bg-[#0A0A0A] border-r border-[rgba(255,255,255,0.06)] transform transition-transform duration-300",
        mobileOpen ? "translate-x-0" : "-translate-x-full"
      )}>
        <button onClick={() => setMobileOpen(false)} className="absolute top-5 right-4 p-1 rounded text-[rgba(255,255,255,0.55)] hover:text-white">
          <X className="w-5 h-5" />
        </button>
        {expandedContent}
      </div>

      {/* Desktop sidebar */}
      <aside className={cn("hidden lg:flex flex-col flex-shrink-0 relative transition-all duration-200", collapsed ? "w-10" : "w-60")}>
        <div className="absolute inset-0 bg-[#0A0A0A]" />
        <div className="absolute top-0 right-0 bottom-0 w-px bg-[rgba(255,255,255,0.06)]" />
        <div className="relative z-10 flex flex-col h-full">
          {collapsed ? collapsedContent : expandedContent}
        </div>
      </aside>
    </>
  );
}
