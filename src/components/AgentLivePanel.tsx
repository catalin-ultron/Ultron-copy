"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { supabase } from "@/lib/supabase";
import { cn } from "@/lib/utils";
import {
  Search,
  Globe,
  FileSearch,
  PenTool,
  CheckCircle2,
  AlertCircle,
  Play,
  Pause,
  ListChecks,
  Brain,
  Copy,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";

export type AgentId = "sentinel" | "cortex" | "specter" | "striker" | "pulse";

const AGENT_IDS: AgentId[] = ["sentinel", "cortex", "specter", "striker", "pulse"];

type Activity = {
  id: string;
  agent: string;
  action: string;
  detail: string | null;
  created_at: string;
};

function getActionIcon(action: string) {
  const a = action.toLowerCase();
  if (/^search:|^searching/.test(a)) return Search;
  if (/^browser:|^visiting|^navigate/.test(a)) return Globe;
  if (/^analyze:|^extract/.test(a)) return FileSearch;
  if (/^draft:|^writing|^compose/.test(a)) return PenTool;
  if (/^complete:|^done:|^save:|^saved:|^save_content:|^draft_email/.test(a)) return CheckCircle2;
  if (/^error:|^failed/.test(a)) return AlertCircle;
  if (/^memory:|^lesson/.test(a)) return Brain;
  if (/^task:/.test(a)) return ListChecks;
  if (/^standby|^sleeping/.test(a)) return Pause;
  return Play;
}

function formatTime(ts: string): string {
  try {
    const d = new Date(ts);
    return d.toLocaleTimeString("en-US", {
      hour12: false,
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  } catch {
    return "";
  }
}

type Props = {
  open: boolean;
  onToggle: () => void;
  activeAgent: AgentId | null;
  onAgentChange: (agent: AgentId) => void;
};

export function AgentLivePanel({ open, onToggle, activeAgent, onAgentChange }: Props) {
  const currentAgent: AgentId = activeAgent || "cortex";

  const [activities, setActivities] = useState<Record<AgentId, Activity[]>>({
    sentinel: [],
    cortex: [],
    specter: [],
    striker: [],
    pulse: [],
  });
  const [activeAgents, setActiveAgents] = useState<Set<AgentId>>(new Set());
  const [hasNew, setHasNew] = useState<Record<AgentId, boolean>>({
    sentinel: false,
    cortex: false,
    specter: false,
    striker: false,
    pulse: false,
  });
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const lastTsRef = useRef<Record<AgentId, string>>({
    sentinel: new Date(0).toISOString(),
    cortex: new Date(0).toISOString(),
    specter: new Date(0).toISOString(),
    striker: new Date(0).toISOString(),
    pulse: new Date(0).toISOString(),
  });

  const feedEndRef = useRef<HTMLDivElement>(null);

  // Auto-scroll when current agent's feed updates
  const currentFeed = activities[currentAgent];
  useEffect(() => {
    feedEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [currentFeed]);

  // Clear "hasNew" badge when the user switches to that agent's tab
  useEffect(() => {
    setHasNew((prev) => ({ ...prev, [currentAgent]: false }));
  }, [currentAgent]);

  const pollActivity = useCallback(async () => {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (!session?.access_token) return;

    for (const agent of AGENT_IDS) {
      try {
        const since = encodeURIComponent(lastTsRef.current[agent]);
        const res = await fetch(
          `/api/mc/activity?agent=${agent}&since=${since}&limit=50`,
          { headers: { Authorization: `Bearer ${session.access_token}` } }
        );
        if (!res.ok) continue;
        const data = (await res.json()) as { activities: Activity[] };
        const newItems: Activity[] = data.activities || [];
        if (newItems.length > 0) {
          lastTsRef.current[agent] = newItems[newItems.length - 1].created_at;
          setActivities((prev: Record<AgentId, Activity[]>) => ({
            ...prev,
            [agent]: [...prev[agent], ...newItems],
          }));
          // Mark as unread if user is viewing a different tab
          if (agent !== currentAgent) {
            setHasNew((prev) => ({ ...prev, [agent]: true }));
          }
        }
      } catch {
        /* ignore network errors */
      }
    }

    // Update active-agent indicators based on activity in last 60 seconds
    const cutoff60s = new Date(Date.now() - 60_000).toISOString();
    setActivities((prev: Record<AgentId, Activity[]>) => {
      const nextActive = new Set<AgentId>();
      for (const agent of AGENT_IDS) {
        if (prev[agent].some((a: Activity) => a.created_at >= cutoff60s)) {
          nextActive.add(agent);
        }
      }
      setActiveAgents(nextActive);
      return prev; // no state mutation — side-effect only
    });
  }, [currentAgent]);

  useEffect(() => {
    void pollActivity();
    const id = setInterval(pollActivity, 2000);
    return () => clearInterval(id);
  }, [pollActivity]);

  async function handleCopy(text: string, id: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1500);
    } catch {
      /* ignore */
    }
  }

  const feed = activities[currentAgent];
  const isEmpty = feed.length === 0;

  return (
    <div className="flex flex-shrink-0 h-full">
      {/* Toggle strip — always visible, accent-coloured when closed */}
      <button
        onClick={onToggle}
        className={cn(
          "w-6 flex-shrink-0 h-full border-l flex items-center justify-center transition-all",
          open
            ? "bg-[#0A0A0A] border-[rgba(255,255,255,0.06)] text-[rgba(255,255,255,0.3)] hover:text-white hover:bg-[rgba(255,255,255,0.03)]"
            : "bg-[rgba(218,78,36,0.06)] border-[rgba(218,78,36,0.35)] text-[#DA4E24] hover:bg-[rgba(218,78,36,0.12)]"
        )}
        title={open ? "Collapse agent panel" : "Expand agent panel"}
      >
        {open ? (
          <ChevronRight className="w-3 h-3" />
        ) : (
          <ChevronLeft className="w-3 h-3" />
        )}
      </button>

      {/* Panel content — 380px when open, 0 when closed */}
      <div
        className={cn(
          "h-full bg-[#0A0A0A] border-l border-[rgba(255,255,255,0.06)] flex flex-col overflow-hidden transition-all duration-200 ease-in-out",
          open ? "w-[380px]" : "w-0"
        )}
      >
        {/* Agent tabs */}
        <div className="flex border-b border-[rgba(255,255,255,0.06)] px-2 pt-2 gap-0.5 flex-shrink-0">
          {AGENT_IDS.map((agent) => {
            const isRunning = activeAgents.has(agent);
            const isSelected = agent === currentAgent;
            const isNew = hasNew[agent];
            return (
              <button
                key={agent}
                onClick={() => onAgentChange(agent)}
                className={cn(
                  "relative flex items-center gap-1.5 px-2.5 py-2 text-[11px] font-semibold tracking-widest uppercase rounded-t-md transition-all duration-150 whitespace-nowrap",
                  isSelected
                    ? "text-[#DA4E24] border-b-2 border-[#DA4E24] -mb-px opacity-100"
                    : "opacity-40 text-white hover:opacity-60"
                )}
              >
                {isRunning && (
                  <span
                    className={cn(
                      "w-[5px] h-[5px] rounded-full flex-shrink-0 animate-agent-pulse",
                      isSelected ? "bg-[#DA4E24]" : "bg-white"
                    )}
                  />
                )}
                {agent}
                {/* Unread activity badge */}
                {isNew && !isSelected && (
                  <span className="absolute top-1 right-0.5 w-1.5 h-1.5 rounded-full bg-[#DA4E24]" />
                )}
              </button>
            );
          })}
        </div>

        {/* Activity feed */}
        <div className="flex-1 overflow-y-auto px-4 py-4">
          {isEmpty ? (
            <div className="flex flex-col items-center justify-center h-full gap-3 text-center">
              <Pause className="w-7 h-7 text-[rgba(255,255,255,0.12)]" />
              <p className="text-sm text-[rgba(255,255,255,0.35)]">No agents running</p>
              <p className="text-[11px] text-[rgba(255,255,255,0.2)] max-w-[180px] leading-relaxed">
                Create a task from the chat to activate an agent.
              </p>
            </div>
          ) : (
            <div className="relative">
              {/* Vertical timeline line */}
              <div className="absolute left-[11px] top-2 bottom-2 w-px bg-[rgba(255,255,255,0.07)]" />

              <div className="space-y-4">
                {feed.map((activity: Activity, i: number) => {
                  const Icon = getActionIcon(activity.action);
                  const isLast = i === feed.length - 1;

                  return (
                    <div
                      key={activity.id}
                      className="flex gap-3 animate-slideIn"
                    >
                      {/* Icon circle */}
                      <div
                        className={cn(
                          "relative z-10 w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5",
                          isLast
                            ? "bg-white text-black animate-agent-pulse"
                            : "bg-[rgba(255,255,255,0.07)] text-[rgba(255,255,255,0.5)]"
                        )}
                      >
                        <Icon className="w-3 h-3" />
                      </div>

                      {/* Content */}
                      <div className="flex-1 min-w-0 group">
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-[13px] text-[rgba(255,255,255,0.85)] leading-snug break-words">
                            {activity.action}
                          </p>
                          <div className="flex items-center gap-1 flex-shrink-0">
                            <button
                              onClick={() =>
                                handleCopy(
                                  activity.detail
                                    ? `${activity.action}\n${activity.detail}`
                                    : activity.action,
                                  activity.id
                                )
                              }
                              className="opacity-0 group-hover:opacity-100 transition-opacity"
                              title="Copy"
                            >
                              <Copy className="w-3 h-3 text-[rgba(255,255,255,0.35)] hover:text-white transition-colors" />
                            </button>
                            <span className="text-[10px] font-mono text-[rgba(255,255,255,0.3)] mt-0.5">
                              {copiedId === activity.id ? "copied" : formatTime(activity.created_at)}
                            </span>
                          </div>
                        </div>
                        {activity.detail && (
                          <p className="text-[11px] text-[rgba(255,255,255,0.4)] mt-1 leading-relaxed">
                            {activity.detail}
                          </p>
                        )}
                      </div>
                    </div>
                  );
                })}
                <div ref={feedEndRef} />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
