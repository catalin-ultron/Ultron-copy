"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { cn } from "@/lib/utils";
import { Menu, X, Sparkles } from "lucide-react";

const navItems = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/dashboard/chat", label: "Command Center" },
  { href: "/dashboard/leads", label: "Leads" },
  { href: "/dashboard/campaigns", label: "Campaigns" },
  { href: "/dashboard/agents", label: "Agents" },
  { href: "/dashboard/integrations", label: "Integrations" },
  { href: "/dashboard/settings", label: "Settings" },
];

export default function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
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
      {/* Traffic light dots */}
      <div className="flex items-center gap-2 px-5 pt-5 pb-2">
        <div className="w-3 h-3 rounded-full bg-[#FF5F57]" />
        <div className="w-3 h-3 rounded-full bg-[#FEBC2E]" />
        <div className="w-3 h-3 rounded-full bg-[#28C840]" />
      </div>

      {/* Logo */}
      <div className="flex items-center gap-3 px-5 py-4">
        <div className="flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center"
          style={{ background: "linear-gradient(180deg, #FF8918 0%, #A22904 30%, #000000 50%, #0098F3 100%)" }}
        >
          <div className="w-6 h-6 rounded-full bg-black flex items-center justify-center">
            <div className="ai-star-xs" />
          </div>
        </div>
        <span className="text-base font-heading font-semibold text-white tracking-wide">Ultron AI</span>
      </div>

      {/* Deploy me button */}
      <div className="px-4 pb-4">
        <Link
          href="/dashboard/chat"
          className="w-full flex items-center justify-center gap-2 text-sm font-medium py-2.5 px-4 rounded-xl border border-[rgba(255,255,255,0.08)] text-white hover:bg-[rgba(255,255,255,0.04)] hover:border-[rgba(255,255,255,0.15)] transition-all duration-200"
        >
          <Sparkles className="w-4 h-4" />
          Deploy me
        </Link>
      </div>

      {/* Navigation — plain text, no icons */}
      <nav className="flex-1 px-4 py-2 space-y-0.5 overflow-y-auto">
        {navItems.map((item) => {
          const active = isActive(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMobileOpen(false)}
              className={cn(
                "block px-3 py-2.5 rounded-lg text-sm transition-all duration-200",
                active
                  ? "text-white font-medium"
                  : "text-[rgba(255,255,255,0.4)] hover:text-[rgba(255,255,255,0.7)]"
              )}
            >
              {item.label}
            </Link>
          );
        })}
      </nav>

      {/* Bottom links */}
      <div className="px-4 py-5 space-y-0.5">
        <Link
          href="/dashboard/settings"
          className="block px-3 py-2.5 rounded-lg text-sm text-[rgba(255,255,255,0.4)] hover:text-[rgba(255,255,255,0.7)] transition-all duration-200"
        >
          My account
        </Link>
        <button
          onClick={handleSignOut}
          className="block w-full text-left px-3 py-2.5 rounded-lg text-sm text-[rgba(255,255,255,0.4)] hover:text-[rgba(255,255,255,0.7)] transition-all duration-200"
        >
          Log out
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Mobile hamburger */}
      <button
        onClick={() => setMobileOpen(true)}
        className="lg:hidden fixed top-4 left-4 z-50 p-2 rounded-lg bg-surface border border-border"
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
        <button onClick={() => setMobileOpen(false)} className="absolute top-4 right-4 p-1 rounded text-[rgba(255,255,255,0.4)] hover:text-white">
          <X className="w-5 h-5" />
        </button>
        {sidebarContent}
      </div>

      {/* Desktop sidebar */}
      <aside className="hidden lg:flex flex-col w-56 bg-[#0A0A0A] border-r border-[rgba(255,255,255,0.06)] flex-shrink-0">
        {sidebarContent}
      </aside>
    </>
  );
}
