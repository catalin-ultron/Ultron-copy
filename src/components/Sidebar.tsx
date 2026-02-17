"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { cn } from "@/lib/utils";
import {
  LayoutDashboard,
  MessageSquare,
  Users,
  Send,
  FileText,
  Handshake,
  Bot,
  Plug,
  Radio,
  Settings,
  LogOut,
  ChevronLeft,
  ChevronRight,
  Menu,
  X,
  Sparkles,
} from "lucide-react";

const navItems = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/dashboard/chat", label: "Chat", icon: MessageSquare },
  { href: "/dashboard/leads", label: "Leads", icon: Users },
  { href: "/dashboard/campaigns", label: "Campaigns", icon: Send },
  { href: "/dashboard/content", label: "Content", icon: FileText },
  { href: "/dashboard/deals", label: "Deals", icon: Handshake },
  { href: "/dashboard/agents", label: "Agents", icon: Bot },
  { href: "/dashboard/integrations", label: "Integrations", icon: Plug },
  { href: "/dashboard/channels", label: "Channels", icon: Radio },
  { href: "/dashboard/settings", label: "Settings", icon: Settings },
];

export default function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  async function handleSignOut() {
    await supabase.auth.signOut();
    router.push("/login");
  }

  const isActive = (href: string) => {
    if (href === "/dashboard") return pathname === "/dashboard";
    return pathname.startsWith(href);
  };

  const sidebarContent = (
    <div className="flex flex-col h-full">
      {/* Logo */}
      <div className="flex items-center gap-3 px-4 py-5 border-b border-border">
        <div className="flex-shrink-0 w-9 h-9 rounded-xl flex items-center justify-center" style={{ background: "linear-gradient(135deg, #E8622C, #3B82F6)" }}>
          <div className="w-7 h-7 rounded-lg bg-surface flex items-center justify-center">
            <div className="ai-star-sm" />
          </div>
        </div>
        {!collapsed && (
          <div className="flex-1 min-w-0">
            <h1 className="text-base font-heading font-bold text-text-primary tracking-wide">ULTRON</h1>
            <p className="text-[10px] text-text-tertiary uppercase tracking-widest">Operating System</p>
          </div>
        )}
      </div>

      {/* Quick action */}
      {!collapsed && (
        <div className="px-3 pt-4 pb-2">
          <Link
            href="/dashboard/chat"
            className="btn-primary w-full flex items-center justify-center gap-2 text-sm py-2.5"
          >
            <Sparkles className="w-4 h-4" />
            New Chat
          </Link>
        </div>
      )}

      {/* Navigation */}
      <nav className="flex-1 px-3 py-3 space-y-0.5 overflow-y-auto">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = isActive(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMobileOpen(false)}
              className={cn(
                "flex items-center gap-3 px-3 py-2.5 rounded-lg transition-all duration-200",
                active
                  ? "bg-surface-hover text-text-primary"
                  : "text-text-secondary hover:text-text-primary hover:bg-surface-hover/50"
              )}
            >
              <Icon className={cn("w-[18px] h-[18px] flex-shrink-0", active && "text-primary")} />
              {!collapsed && (
                <span className="text-sm font-medium">{item.label}</span>
              )}
            </Link>
          );
        })}
      </nav>

      {/* Bottom */}
      <div className="px-3 py-4 border-t border-border space-y-0.5">
        <button
          onClick={() => setCollapsed(!collapsed)}
          className="hidden lg:flex items-center gap-3 px-3 py-2.5 rounded-lg text-text-tertiary hover:text-text-secondary hover:bg-surface-hover/50 transition-all duration-200 w-full"
        >
          {collapsed ? (
            <ChevronRight className="w-[18px] h-[18px]" />
          ) : (
            <>
              <ChevronLeft className="w-[18px] h-[18px]" />
              <span className="text-sm">Collapse</span>
            </>
          )}
        </button>
        <button
          onClick={handleSignOut}
          className="flex items-center gap-3 px-3 py-2.5 rounded-lg text-text-tertiary hover:text-danger hover:bg-danger/5 transition-all duration-200 w-full"
        >
          <LogOut className="w-[18px] h-[18px]" />
          {!collapsed && <span className="text-sm">Sign out</span>}
        </button>
      </div>
    </div>
  );

  return (
    <>
      <button
        onClick={() => setMobileOpen(true)}
        className="lg:hidden fixed top-4 left-4 z-50 p-2 rounded-lg bg-surface border border-border"
      >
        <Menu className="w-5 h-5 text-text-primary" />
      </button>

      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 bg-black/60 z-40" onClick={() => setMobileOpen(false)} />
      )}

      <div className={cn(
        "lg:hidden fixed inset-y-0 left-0 z-50 w-64 bg-surface border-r border-border transform transition-transform duration-300",
        mobileOpen ? "translate-x-0" : "-translate-x-full"
      )}>
        <button onClick={() => setMobileOpen(false)} className="absolute top-4 right-4 p-1 rounded text-text-tertiary hover:text-text-primary">
          <X className="w-5 h-5" />
        </button>
        {sidebarContent}
      </div>

      <aside className={cn(
        "hidden lg:flex flex-col bg-surface border-r border-border transition-all duration-300 flex-shrink-0",
        collapsed ? "w-[68px]" : "w-60"
      )}>
        {sidebarContent}
      </aside>
    </>
  );
}
