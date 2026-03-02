"use client";

import { useState, useEffect, Suspense } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { cn, formatRelativeTime } from "@/lib/utils";
import {
  MessageSquare,
  Plug,
  Settings,
  Sparkles,
  User,
  LogOut,
  Menu,
  X,
  PanelLeftClose,
  PanelLeftOpen,
  Shield,
  Users,
  Brain,
  Target,
  Trash2,
} from "lucide-react";

type ConversationItem = {
  id: string;
  updated_at: string;
  preview: string;
  department: string | null;
};

const navItems = [
  { href: "/dashboard", label: "Command Center", icon: Shield },
  { href: "/dashboard/chat", label: "Chat", icon: MessageSquare },
  { href: "/dashboard/agents", label: "Agents", icon: Users },
  { href: "/dashboard/leads", label: "Leads", icon: Target },
  { href: "/dashboard/memory", label: "Memory", icon: Brain },
  { href: "/dashboard/integrations", label: "Integrations", icon: Plug },
  { href: "/dashboard/settings", label: "Settings", icon: Settings },
];

// ── RecentsSection ───────────────────────────────────────────────────────────
// Isolated component so useSearchParams() stays out of the layout's Sidebar.
// Wrapped in <Suspense> inside Sidebar so it never affects the layout's state.

type RecentsSectionProps = {
  conversations: ConversationItem[];
  onNavigate: (conv: ConversationItem) => void;
  onDelete: (id: string, e: React.MouseEvent) => void;
};

function RecentsSection({ conversations, onNavigate, onDelete }: RecentsSectionProps) {
  const searchParams = useSearchParams();
  const activeConvId = searchParams.get("conv");

  return (
    <div className="mt-4 px-3">
      <p className="text-[10px] font-medium text-[rgba(255,255,255,0.2)] uppercase tracking-wider px-3 mb-1.5">
        Recents
      </p>
      <div className="space-y-0.5">
        {conversations.map((conv) => (
          // Outer wrapper: div with hover state, two sibling buttons (no nesting)
          <div
            key={conv.id}
            className={cn(
              "flex items-center rounded-lg group hover:bg-[rgba(255,255,255,0.03)] transition-colors",
              activeConvId === conv.id && "bg-[rgba(255,255,255,0.05)]"
            )}
          >
            <button
              onClick={() => onNavigate(conv)}
              className="flex-1 flex items-start gap-2 px-3 py-2 min-w-0 text-left"
            >
              <MessageSquare className="w-3 h-3 text-[rgba(255,255,255,0.2)] flex-shrink-0 mt-0.5" />
              <div className="flex-1 min-w-0">
                <p className="text-[12px] text-[rgba(255,255,255,0.55)] truncate leading-snug">
                  {conv.preview}
                </p>
                <p className="text-[10px] text-[rgba(255,255,255,0.25)] mt-0.5">
                  {formatRelativeTime(conv.updated_at)}
                </p>
              </div>
            </button>
            <button
              onClick={(e) => onDelete(conv.id, e)}
              className="opacity-0 group-hover:opacity-100 px-2 py-2 text-[rgba(255,255,255,0.2)] hover:text-red-400 transition-all flex-shrink-0"
            >
              <Trash2 className="w-3 h-3" />
            </button>
          </div>
        ))}
        {conversations.length === 0 && (
          <p className="text-[11px] text-[rgba(255,255,255,0.2)] px-3">No conversations yet</p>
        )}
      </div>
    </div>
  );
}

// ── Main Sidebar ─────────────────────────────────────────────────────────────

export default function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  // NOTE: useSearchParams() is intentionally NOT called here (layout component).
  // It lives only in RecentsSection, which is wrapped in its own <Suspense>.
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [conversations, setConversations] = useState<ConversationItem[]>([]);

  const isOnChat = pathname.startsWith("/dashboard/chat");

  // Fetch conversations when on chat page; refresh on custom event
  useEffect(() => {
    if (!isOnChat) {
      setConversations([]);
      return;
    }

    let cancelled = false;

    async function fetchConvs() {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token || cancelled) return;
      const res = await fetch("/api/chat/conversations", {
        headers: { Authorization: `Bearer ${session.access_token}` },
      });
      if (!res.ok || cancelled) return;
      const data = await res.json();
      if (!cancelled) setConversations(data.conversations || []);
    }

    fetchConvs();

    const handler = () => fetchConvs();
    window.addEventListener("ultronConvsUpdated", handler);
    return () => {
      cancelled = true;
      window.removeEventListener("ultronConvsUpdated", handler);
    };
  }, [isOnChat]);

  async function handleDeleteConversation(id: string, e: React.MouseEvent) {
    e.stopPropagation();
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.user?.id) return;
    await supabase.from("conversations").delete().eq("id", id).eq("user_id", session.user.id);
    setConversations((prev) => prev.filter((c) => c.id !== id));
    // If the deleted conv was active, navigate to new chat
    // (RecentsSection reads the URL, so we push from here)
    const url = new URL(window.location.href);
    if (url.searchParams.get("conv") === id) {
      router.push("/dashboard/chat");
    }
  }

  function handleNavigate(conv: ConversationItem) {
    router.push(
      `/dashboard/chat?conv=${conv.id}&department=${conv.department || "sales"}`
    );
    setMobileOpen(false);
  }

  async function handleSignOut() {
    await supabase.auth.signOut();
    router.push("/login");
  }

  const isActive = (href: string) => {
    if (href === "/dashboard") {
      return pathname === "/dashboard" || pathname.startsWith("/dashboard/mission-control");
    }
    return pathname.startsWith(href);
  };

  const sidebarContent = (
    <div className="flex flex-col h-full">
      {/* Logo */}
      {collapsed ? (
        <div className="flex flex-col items-center pt-6 pb-3 gap-2">
          <Image src="/logo.png" alt="Ultron" width={28} height={28} />
          <button
            onClick={() => setCollapsed(false)}
            className="hidden lg:block p-1 rounded hover:bg-[rgba(255,255,255,0.06)] transition-colors"
            title="Expand sidebar"
          >
            <PanelLeftOpen className="w-3.5 h-3.5 text-[rgba(255,255,255,0.3)] hover:text-[rgba(255,255,255,0.6)]" />
          </button>
        </div>
      ) : (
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
      )}

      {/* New Chat button */}
      <div className={cn("pb-5", collapsed ? "px-2" : "px-4")}>
        <Link
          href="/dashboard/chat"
          className={cn(
            "w-full flex items-center justify-center gap-2 text-sm font-medium py-2.5 rounded-xl border border-[rgba(255,255,255,0.08)] text-white hover:bg-[rgba(255,255,255,0.04)] hover:border-[rgba(255,255,255,0.15)] transition-all duration-200",
            collapsed ? "px-2" : "px-4"
          )}
          title="New Chat"
        >
          <Sparkles className="w-4 h-4 flex-shrink-0" />
          {!collapsed && "New Chat"}
        </Link>
      </div>

      {/* Middle scrollable area: nav + recents */}
      <div className="flex-1 overflow-y-auto">
        <nav className={cn("space-y-0.5", collapsed ? "px-2" : "px-3")}>
          {navItems.map((item) => {
            const active = isActive(item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                title={collapsed ? item.label : undefined}
                className={cn(
                  "flex items-center gap-3 py-2 rounded-lg text-[13px] transition-all duration-200",
                  collapsed ? "px-2 justify-center" : "px-3",
                  active
                    ? "text-white font-medium"
                    : "text-[rgba(255,255,255,0.35)] hover:text-[rgba(255,255,255,0.65)]"
                )}
              >
                <Icon className={cn(
                  "w-[16px] h-[16px] flex-shrink-0",
                  active ? "text-white" : "text-[rgba(255,255,255,0.25)]"
                )} />
                {!collapsed && item.label}
              </Link>
            );
          })}
        </nav>

        {/* Recents — only shown on /dashboard/chat when not collapsed.
            RecentsSection is in its own Suspense so useSearchParams()
            never bubbles up to the layout and resets its loading state. */}
        {isOnChat && !collapsed && (
          <Suspense fallback={null}>
            <RecentsSection
              conversations={conversations}
              onNavigate={handleNavigate}
              onDelete={handleDeleteConversation}
            />
          </Suspense>
        )}
      </div>

      {/* Bottom */}
      <div className={cn("py-5 space-y-0.5 border-t border-[rgba(255,255,255,0.04)]", collapsed ? "px-2" : "px-3")}>
        <Link
          href="/dashboard/settings"
          title={collapsed ? "My account" : undefined}
          className={cn(
            "flex items-center gap-3 py-2 rounded-lg text-[13px] text-[rgba(255,255,255,0.35)] hover:text-[rgba(255,255,255,0.65)] transition-all duration-200",
            collapsed ? "px-2 justify-center" : "px-3"
          )}
        >
          <User className="w-[16px] h-[16px] text-[rgba(255,255,255,0.25)]" />
          {!collapsed && "My account"}
        </Link>
        <button
          onClick={handleSignOut}
          title={collapsed ? "Log out" : undefined}
          className={cn(
            "flex items-center gap-3 w-full text-left py-2 rounded-lg text-[13px] text-[rgba(255,255,255,0.35)] hover:text-[rgba(255,255,255,0.65)] transition-all duration-200",
            collapsed ? "px-2 justify-center" : "px-3"
          )}
        >
          <LogOut className="w-[16px] h-[16px] text-[rgba(255,255,255,0.25)]" />
          {!collapsed && "Log out"}
        </button>
      </div>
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
        <button onClick={() => setMobileOpen(false)} className="absolute top-5 right-4 p-1 rounded text-[rgba(255,255,255,0.4)] hover:text-white">
          <X className="w-5 h-5" />
        </button>
        {sidebarContent}
      </div>

      {/* Desktop sidebar */}
      <aside className={cn("hidden lg:flex flex-col flex-shrink-0 relative transition-all duration-200", collapsed ? "w-16" : "w-60")}>
        {/* Sidebar background */}
        <div className="absolute inset-0 bg-[#0A0A0A]" />
        {/* Gradient right border */}
        <div className="absolute top-0 right-0 bottom-0 w-px bg-gradient-to-b from-[rgba(255,255,255,0.06)] via-[rgba(255,255,255,0.06)] to-[rgba(218,78,36,0.4)]" />
        <div className="relative z-10 flex flex-col h-full">
          {sidebarContent}
        </div>
      </aside>
    </>
  );
}
