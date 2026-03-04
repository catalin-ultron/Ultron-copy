"use client";

declare global {
  interface Window {
    Intercom: (...args: unknown[]) => void;
  }
}

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { cn } from "@/lib/utils";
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
  LifeBuoy,
} from "lucide-react";

const navItems = [
  { href: "/dashboard", label: "Command Center", icon: Shield },
  { href: "/dashboard/chat", label: "Chat", icon: MessageSquare },
  { href: "/dashboard/agents", label: "Agents", icon: Users },
  { href: "/dashboard/leads", label: "Leads", icon: Target },
  { href: "/dashboard/memory", label: "Memory", icon: Brain },
  { href: "/dashboard/integrations", label: "Integrations", icon: Plug },
  { href: "/dashboard/settings", label: "Settings", icon: Settings },
];

export default function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);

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

      {/* Navigation */}
      <nav className={cn("flex-1 space-y-0.5 overflow-y-auto", collapsed ? "px-2" : "px-3")}>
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

      {/* Bottom */}
      <div className={cn("py-5 space-y-0.5 border-t border-[rgba(255,255,255,0.04)]", collapsed ? "px-2" : "px-3")}>
        <button
          onClick={() => window.Intercom("show")}
          title={collapsed ? "Get Help" : undefined}
          className={cn(
            "flex items-center gap-3 w-full text-left py-2 rounded-lg text-[13px] text-[rgba(255,255,255,0.35)] hover:text-[rgba(255,255,255,0.65)] transition-all duration-200",
            collapsed ? "px-2 justify-center" : "px-3"
          )}
        >
          <LifeBuoy className="w-[16px] h-[16px] text-[rgba(255,255,255,0.25)]" />
          {!collapsed && "Get Help"}
        </button>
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
