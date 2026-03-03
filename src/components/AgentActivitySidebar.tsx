"use client";

import { useState, useEffect, useRef } from "react";
import { supabase } from "@/lib/supabase";
import { formatRelativeTime } from "@/lib/utils";
import { Shield, Brain, Eye, Zap, Activity, PanelRightClose, PanelRight } from "lucide-react";

const AGENT_TABS = ["SENTINEL", "CORTEX", "SPECTER", "STRIKER", "PULSE"] as const;
type AgentTab = (typeof AGENT_TABS)[number];

const AGENT_META: Record<AgentTab, { color: string; icon: typeof Shield }> = {
  SENTINEL: { color: "#F59E0B", icon: Shield },
  CORTEX: { color: "#3B82F6", icon: Brain },
  SPECTER: { color: "#8B5CF6", icon: Eye },
  STRIKER: { color: "#EF4444", icon: Zap },
  PULSE: { color: "#10B981", icon: Activity },
};

interface ActivityEntry {
  id: string;
  description: string;
  created_at: string;
  agent_name?: string;
}

export default function AgentActivitySidebar() {
  const [open, setOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<AgentTab>("SENTINEL");
  const [activities, setActivities] = useState<ActivityEntry[]>([]);
  const [userId, setUserId] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  // Get user session
  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session) setUserId(session.user.id);
    });
  }, []);

  // Fetch activities for the active tab + realtime subscription
  useEffect(() => {
    if (!userId) return;

    const agentName = activeTab.charAt(0) + activeTab.slice(1).toLowerCase();

    async function fetchActivities() {
      const { data } = await supabase
        .from("activity_feed")
        .select("*")
        .eq("user_id", userId)
        .ilike("description", `[${agentName}]%`)
        .order("created_at", { ascending: false })
        .limit(50);

      if (data) {
        setActivities(data.map((d) => ({
          id: d.id,
          description: parseDescription(d.description),
          created_at: d.created_at,
          agent_name: agentName,
        })));
      }
    }

    fetchActivities();

    // Realtime subscription
    const channel = supabase
      .channel(`activity-${activeTab}-${userId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "activity_feed",
          filter: `user_id=eq.${userId}`,
        },
        (payload) => {
          const desc = (payload.new as { description?: string }).description || "";
          if (desc.toLowerCase().includes(`[${agentName.toLowerCase()}]`)) {
            const entry: ActivityEntry = {
              id: (payload.new as { id: string }).id,
              description: parseDescription(desc),
              created_at: (payload.new as { created_at: string }).created_at,
              agent_name: agentName,
            };
            setActivities((prev) => [entry, ...prev].slice(0, 50));
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [userId, activeTab]);

  // Auto-scroll to top on new entries
  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0, behavior: "smooth" });
  }, [activities.length]);

  const meta = AGENT_META[activeTab];
  const Icon = meta.icon;

  return (
    <>
      {/* Toggle button — always visible */}
      <button
        onClick={() => setOpen(!open)}
        className="absolute top-4 right-4 z-10 p-2 rounded-lg text-[rgba(255,255,255,0.25)] hover:text-[rgba(255,255,255,0.5)] hover:bg-[rgba(255,255,255,0.04)] transition-all"
      >
        {open ? <PanelRightClose className="w-4 h-4" /> : <PanelRight className="w-4 h-4" />}
      </button>

      {/* Sidebar panel */}
      <div
        className={`border-l border-[rgba(255,255,255,0.06)] bg-[#0A0A0A] flex flex-col transition-all duration-300 overflow-hidden ${
          open ? "w-80" : "w-0"
        }`}
      >
        {/* Header */}
        <div className="px-4 py-3 border-b border-[rgba(255,255,255,0.06)] flex items-center gap-2 min-w-[320px]">
          <div className="w-1.5 h-1.5 rounded-full bg-green-500 animate-pulse" />
          <span className="font-heading text-xs text-[rgba(255,255,255,0.4)] uppercase tracking-wider">
            Agent Activity
          </span>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-[rgba(255,255,255,0.06)] min-w-[320px] overflow-x-auto">
          {AGENT_TABS.map((tab) => {
            const tabMeta = AGENT_META[tab];
            const TabIcon = tabMeta.icon;
            const isActive = activeTab === tab;
            return (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                className={`flex-1 flex flex-col items-center gap-1 py-2.5 px-1 text-[9px] font-heading uppercase tracking-wider transition-all border-b-2 ${
                  isActive
                    ? "border-current"
                    : "border-transparent text-[rgba(255,255,255,0.25)] hover:text-[rgba(255,255,255,0.4)]"
                }`}
                style={isActive ? { color: tabMeta.color } : undefined}
              >
                <TabIcon className="w-3.5 h-3.5" />
                {tab}
              </button>
            );
          })}
        </div>

        {/* Active agent header */}
        <div className="px-4 py-2.5 border-b border-[rgba(255,255,255,0.06)] flex items-center gap-2 min-w-[320px]">
          <div
            className="w-6 h-6 rounded flex items-center justify-center"
            style={{ backgroundColor: `${meta.color}20` }}
          >
            <Icon className="w-3.5 h-3.5" style={{ color: meta.color }} />
          </div>
          <span className="text-xs font-semibold text-white">
            {activeTab.charAt(0) + activeTab.slice(1).toLowerCase()}
          </span>
          <span className="text-[10px] text-[rgba(255,255,255,0.25)] ml-auto">
            {activities.length} events
          </span>
        </div>

        {/* Activity feed */}
        <div ref={scrollRef} className="flex-1 overflow-y-auto min-w-[320px]">
          <div className="p-3 space-y-0.5">
            {activities.map((entry) => (
              <div
                key={entry.id}
                className="flex items-start gap-3 py-2 px-2 rounded-lg hover:bg-[rgba(255,255,255,0.02)] transition-colors"
              >
                <span className="text-[10px] text-[rgba(255,255,255,0.15)] shrink-0 tabular-nums pt-0.5 w-12">
                  {formatRelativeTime(entry.created_at)}
                </span>
                <div className="flex-1 min-w-0">
                  <p className="text-xs text-[rgba(255,255,255,0.65)] leading-relaxed">
                    {entry.description}
                  </p>
                </div>
              </div>
            ))}

            {activities.length === 0 && (
              <div className="text-center py-12">
                <Icon className="w-8 h-8 mx-auto mb-3" style={{ color: `${meta.color}30` }} />
                <p className="text-[11px] text-[rgba(255,255,255,0.2)] font-heading">
                  No activity from {activeTab.charAt(0) + activeTab.slice(1).toLowerCase()} yet
                </p>
                <p className="text-[10px] text-[rgba(255,255,255,0.1)] mt-1">
                  Waiting for events...
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </>
  );
}

/** Strip "[AgentName] " prefix from description */
function parseDescription(desc: string): string {
  return desc.replace(/^\[[^\]]+\]\s*/, "");
}
