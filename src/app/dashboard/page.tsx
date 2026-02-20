"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { formatRelativeTime } from "@/lib/utils";
import {
  MessageSquare,
  Mail,
  Plug,
  Radio,
  Send,
  Wrench,
  MessageCircle,
  Copy,
  Check,
  ArrowRight,
  Clock,
} from "lucide-react";

type KPI = {
  label: string;
  value: number;
  icon: React.ElementType;
};

type ActivityEntry = {
  id: string;
  description: string;
  created_at: string;
};

export default function DashboardPage() {
  const [loading, setLoading] = useState(true);
  const [kpis, setKpis] = useState<KPI[]>([]);
  const [activity, setActivity] = useState<ActivityEntry[]>([]);
  const [workspaceCode, setWorkspaceCode] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    async function loadData() {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) { setLoading(false); return; }

      const userId = session.user.id;

      // Get conversation IDs for message count
      const { data: userConvs } = await supabase
        .from("conversations")
        .select("id")
        .eq("user_id", userId);
      const convIds = userConvs?.map((c) => c.id) || [];

      // Fetch all KPIs, profile, and activity in parallel
      const [convRes, msgRes, intRes, chanRes, profileRes, activityRes] = await Promise.all([
        supabase.from("conversations").select("id", { count: "exact", head: true }).eq("user_id", userId),
        convIds.length > 0
          ? supabase.from("messages").select("id", { count: "exact", head: true }).in("conversation_id", convIds)
          : Promise.resolve({ count: 0 }),
        supabase.from("integrations").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("status", "active"),
        supabase.from("channel_connections").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("status", "connected"),
        fetch("/api/profile", {
          headers: { Authorization: `Bearer ${session.access_token}` },
        }).then(r => r.ok ? r.json() : { profile: null }),
        supabase.from("activity_feed").select("*").eq("user_id", userId).order("created_at", { ascending: false }).limit(10),
      ]);

      setKpis([
        { label: "Conversations", value: convRes.count ?? 0, icon: MessageSquare },
        { label: "Messages", value: msgRes.count ?? 0, icon: Mail },
        { label: "Integrations Connected", value: intRes.count ?? 0, icon: Plug },
        { label: "Channels Linked", value: chanRes.count ?? 0, icon: Radio },
      ]);

      setWorkspaceCode(profileRes.profile?.workspace_code || "");
      setActivity(activityRes.data || []);
      setLoading(false);
    }
    loadData();
  }, []);

  function handleCopy() {
    if (!workspaceCode) return;
    navigator.clipboard.writeText(workspaceCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  const showGetStarted = kpis.every((k) => k.value === 0) || activity.length === 0;

  if (loading) {
    return (
      <div className="p-6 lg:p-8">
        <div className="animate-pulse space-y-6">
          <div className="h-8 bg-[rgba(255,255,255,0.04)] rounded w-48" />
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[...Array(4)].map((_, i) => <div key={i} className="h-24 bg-[rgba(255,255,255,0.04)] rounded-xl" />)}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 lg:p-8 space-y-6">
      <div>
        <h1 className="text-2xl font-heading font-bold text-white">Command Center</h1>
        <p className="text-[rgba(255,255,255,0.4)] text-sm mt-1">Your Ultron overview</p>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div key={kpi.label} className="border border-[rgba(255,255,255,0.08)] rounded-xl p-4">
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs text-[rgba(255,255,255,0.4)]">{kpi.label}</span>
                <Icon className="w-4 h-4 text-[rgba(255,255,255,0.2)]" />
              </div>
              <span className="text-2xl font-heading font-bold text-white">{kpi.value}</span>
            </div>
          );
        })}
      </div>

      {/* Get Started OR Recent Activity */}
      {showGetStarted ? (
        <div className="space-y-4">
          <h2 className="text-lg font-heading font-semibold text-white">Get Started</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* Card 1: Connect a Channel */}
            <div className="border border-[rgba(255,255,255,0.08)] rounded-xl p-5 space-y-4">
              <div className="w-10 h-10 rounded-xl bg-[rgba(218,78,36,0.1)] border border-[rgba(218,78,36,0.2)] flex items-center justify-center">
                <Send className="w-5 h-5 text-[#DA4E24]" />
              </div>
              <div>
                <h3 className="font-heading font-semibold text-white text-sm">Connect a Channel</h3>
                <p className="text-xs text-[rgba(255,255,255,0.45)] mt-1">
                  Chat with Ultron on Telegram or WhatsApp. Your AI business operator lives there.
                </p>
              </div>

              <div className="flex gap-2">
                <a
                  href="https://t.me/ultron_biz_bot"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex-1 flex items-center justify-center gap-1.5 text-xs font-medium py-2 px-3 rounded-lg bg-[#DA4E24] text-white hover:bg-[#E8622C] transition-all"
                >
                  <Send className="w-3.5 h-3.5" />
                  Telegram
                </a>
                <a
                  href="#"
                  className="flex-1 flex items-center justify-center gap-1.5 text-xs font-medium py-2 px-3 rounded-lg border border-[rgba(255,255,255,0.08)] text-[rgba(255,255,255,0.5)] hover:text-white hover:bg-[rgba(255,255,255,0.04)] transition-all"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  WhatsApp
                </a>
              </div>

              {workspaceCode && (
                <div className="pt-3 border-t border-[rgba(255,255,255,0.06)] space-y-2">
                  <p className="text-[11px] text-[rgba(255,255,255,0.35)]">Your workspace code:</p>
                  <div className="flex items-center gap-2">
                    <code className="flex-1 text-sm font-mono text-[#DA4E24] bg-[rgba(218,78,36,0.08)] border border-[rgba(218,78,36,0.15)] rounded-lg px-3 py-1.5">
                      {workspaceCode}
                    </code>
                    <button
                      onClick={handleCopy}
                      className="p-1.5 rounded-lg border border-[rgba(255,255,255,0.08)] text-[rgba(255,255,255,0.4)] hover:text-white transition-colors"
                    >
                      {copied ? <Check className="w-3.5 h-3.5 text-white" /> : <Copy className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                  <p className="text-[11px] text-[rgba(255,255,255,0.3)]">
                    Send <span className="text-[rgba(255,255,255,0.5)] font-medium">/connect {workspaceCode}</span> to link your account
                  </p>
                </div>
              )}
            </div>

            {/* Card 2: Connect Your Tools */}
            <div className="border border-[rgba(255,255,255,0.08)] rounded-xl p-5 space-y-4">
              <div className="w-10 h-10 rounded-xl bg-[rgba(255,255,255,0.04)] border border-[rgba(255,255,255,0.08)] flex items-center justify-center">
                <Wrench className="w-5 h-5 text-white" />
              </div>
              <div>
                <h3 className="font-heading font-semibold text-white text-sm">Connect Your Tools</h3>
                <p className="text-xs text-[rgba(255,255,255,0.45)] mt-1">
                  Let Ultron access your Gmail, Calendar, and CRM so it can send emails, schedule meetings, and manage leads autonomously.
                </p>
              </div>
              <Link
                href="/dashboard/integrations"
                className="flex items-center justify-center gap-1.5 text-xs font-medium py-2 px-3 rounded-lg border border-[rgba(255,255,255,0.08)] text-white hover:bg-[rgba(255,255,255,0.04)] transition-all w-full"
              >
                Go to Integrations
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            {/* Card 3: Chat from the Web */}
            <div className="border border-[rgba(255,255,255,0.08)] rounded-xl p-5 space-y-4">
              <div className="w-10 h-10 rounded-xl bg-[rgba(255,255,255,0.04)] border border-[rgba(255,255,255,0.08)] flex items-center justify-center">
                <MessageSquare className="w-5 h-5 text-white" />
              </div>
              <div>
                <h3 className="font-heading font-semibold text-white text-sm">Chat from the Web</h3>
                <p className="text-xs text-[rgba(255,255,255,0.45)] mt-1">
                  Prefer typing here? Ultron works in the browser too. Same brain, same memory.
                </p>
              </div>
              <Link
                href="/dashboard/chat"
                className="flex items-center justify-center gap-1.5 text-xs font-medium py-2 px-3 rounded-lg border border-[rgba(255,255,255,0.08)] text-white hover:bg-[rgba(255,255,255,0.04)] transition-all w-full"
              >
                Open Chat
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        </div>
      ) : (
        <div className="border border-[rgba(255,255,255,0.08)] rounded-2xl p-6">
          <h2 className="text-lg font-heading font-semibold text-white mb-5">Recent Activity</h2>
          <div className="space-y-0">
            {activity.map((entry) => (
              <div key={entry.id} className="flex items-start gap-3 py-3 border-b border-[rgba(255,255,255,0.04)] last:border-b-0">
                <Clock className="w-4 h-4 text-[rgba(255,255,255,0.2)] mt-0.5 flex-shrink-0" />
                <div className="flex-1 min-w-0">
                  <p className="text-sm text-[rgba(255,255,255,0.7)]">{entry.description}</p>
                  <p className="text-xs text-[rgba(255,255,255,0.3)] mt-0.5">{formatRelativeTime(entry.created_at)}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
