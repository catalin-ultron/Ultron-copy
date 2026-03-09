"use client";

import { useEffect, useState, useCallback } from "react";
import {
  Cpu,
  RefreshCw,
  Activity,
  CheckCircle,
  XCircle,
  Clock,
  Zap,
  FileText,
  Brain,
  Loader2,
  Play,
  Pause,
  Terminal,
  ListTodo,
} from "lucide-react";
import MarkdownContent from "@/components/MarkdownContent";

interface OpsEvent {
  id: string;
  kind: string;
  title: string;
  summary: string;
  created_at: string;
}

interface OpsStep {
  id: string;
  kind: string;
  status: string;
  created_at: string;
  started_at: string | null;
}

interface HealthData {
  ok: boolean;
  checkedAt: string;
  tables: Record<string, { reachable: boolean; rowCount: number }>;
}

interface ActionLogEntry {
  id: string;
  agent: string;
  action: string;
  status: string;
  category: string;
  created_at: string;
}

interface StandupData {
  ok: boolean;
  text: string;
  highlights: string[];
  metrics: {
    eventsInWindow: number;
    queueDepth: { queued: number; running: number };
    stepsInWindow: Record<string, number>;
    missionsInWindow: Record<string, number>;
    memoriesInWindow: number;
    agentActions?: { total: number; success: number; failure: number; pending: number };
    taskCounts?: { inbox: number; in_progress: number; review: number; done: number };
  };
  recentEvents: OpsEvent[];
  activeSteps: OpsStep[];
  recentActions?: ActionLogEntry[];
}

export default function OpsPage() {
  const [health, setHealth] = useState<HealthData | null>(null);
  const [standup, setStandup] = useState<StandupData | null>(null);
  const [loading, setLoading] = useState(true);
  const [standupLoading, setStandupLoading] = useState(false);
  const [heartbeatLoading, setHeartbeatLoading] = useState(false);
  const [autoHeartbeat, setAutoHeartbeat] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [briefing, setBriefing] = useState<string | null>(null);
  const [briefingLoading, setBriefingLoading] = useState(false);

  const fetchHealth = useCallback(async () => {
    try {
      const res = await fetch("/api/ops/health");
      const data = await res.json();
      setHealth(data);
    } catch {
      setError("Failed to reach ops health endpoint");
    }
  }, []);

  const fetchStandup = useCallback(async () => {
    setStandupLoading(true);
    try {
      const res = await fetch("/api/ops/standup");
      const data = await res.json();
      if (data.ok) setStandup(data);
      else setError(data.error);
    } catch {
      setError("Failed to generate standup");
    } finally {
      setStandupLoading(false);
    }
  }, []);

  const runHeartbeat = useCallback(async () => {
    setHeartbeatLoading(true);
    try {
      const res = await fetch("/api/ops/heartbeat");
      const data = await res.json();
      if (data.ok) {
        await fetchHealth();
        await fetchStandup();
      } else {
        setError(data.error);
      }
    } catch {
      setError("Heartbeat failed");
    } finally {
      setHeartbeatLoading(false);
    }
  }, [fetchHealth, fetchStandup]);

  const fetchBriefing = async () => {
    setBriefingLoading(true);
    try {
      const res = await fetch("/api/ops/briefing");
      const data = await res.json();
      if (data.ok) setBriefing(data.text || data.briefing || "No briefing available");
      else setError(data.error);
    } catch {
      setError("Failed to generate briefing");
    } finally {
      setBriefingLoading(false);
    }
  };

  // Auto-heartbeat interval (every 60 seconds)
  useEffect(() => {
    if (!autoHeartbeat) return;
    const interval = setInterval(runHeartbeat, 60000);
    return () => clearInterval(interval);
  }, [autoHeartbeat, runHeartbeat]);

  useEffect(() => {
    async function init() {
      await fetchHealth();
      await fetchStandup();
      setLoading(false);
    }
    init();
  }, [fetchHealth, fetchStandup]);

  const statusIcon = (status: string) => {
    switch (status) {
      case "succeeded":
        return <CheckCircle className="w-3.5 h-3.5 text-[#34C759]" />;
      case "failed":
        return <XCircle className="w-3.5 h-3.5 text-[#FF453A]" />;
      case "running":
        return <Loader2 className="w-3.5 h-3.5 text-[#FFD60A] animate-spin" />;
      default:
        return <Clock className="w-3.5 h-3.5 text-[rgba(255,255,255,0.3)]" />;
    }
  };

  if (loading) {
    return (
      <div className="p-6 lg:p-8">
        <div className="animate-pulse space-y-6">
          <div className="h-8 bg-[rgba(255,255,255,0.04)] rounded w-48" />
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {[...Array(3)].map((_, i) => (
              <div key={i} className="h-24 bg-[rgba(255,255,255,0.04)] rounded-xl" />
            ))}
          </div>
          <div className="h-64 bg-[rgba(255,255,255,0.04)] rounded-xl" />
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 lg:p-8 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-heading font-bold text-white">Ops Kernel</h1>
          <p className="text-[rgba(255,255,255,0.55)] text-sm mt-1">
            Autonomous workflow engine — proposals, missions, steps
          </p>
        </div>
        <div className="flex items-center gap-2">
          {/* Auto-heartbeat toggle */}
          <button
            onClick={() => setAutoHeartbeat(!autoHeartbeat)}
            className={`flex items-center gap-2 border rounded-xl px-3 py-2 text-xs transition-colors ${
              autoHeartbeat
                ? "border-[rgba(52,199,89,0.3)] bg-[rgba(52,199,89,0.08)] text-[#34C759]"
                : "border-[rgba(255,255,255,0.08)] text-[rgba(255,255,255,0.5)] hover:text-white hover:bg-[rgba(255,255,255,0.04)]"
            }`}
          >
            {autoHeartbeat ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            {autoHeartbeat ? "Auto ON" : "Auto"}
          </button>
          <button
            onClick={runHeartbeat}
            disabled={heartbeatLoading}
            className="flex items-center gap-2 border border-[rgba(255,255,255,0.08)] rounded-xl px-4 py-2 text-xs text-[rgba(255,255,255,0.5)] hover:text-white hover:bg-[rgba(255,255,255,0.04)] transition-colors disabled:opacity-50"
          >
            <Activity className={`w-3.5 h-3.5 ${heartbeatLoading ? "animate-pulse" : ""}`} />
            {heartbeatLoading ? "Running..." : "Heartbeat"}
          </button>
          <button
            onClick={fetchStandup}
            disabled={standupLoading}
            className="flex items-center gap-2 border border-[rgba(255,255,255,0.08)] rounded-xl px-4 py-2 text-xs text-[rgba(255,255,255,0.5)] hover:text-white hover:bg-[rgba(255,255,255,0.04)] transition-colors disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${standupLoading ? "animate-spin" : ""}`} />
            Standup
          </button>
          <button
            onClick={fetchBriefing}
            disabled={briefingLoading}
            className="flex items-center gap-2 border border-[rgba(255,255,255,0.08)] rounded-xl px-4 py-2 text-xs text-[rgba(255,255,255,0.5)] hover:text-white hover:bg-[rgba(255,255,255,0.04)] transition-colors disabled:opacity-50"
          >
            <Terminal className={`w-3.5 h-3.5 ${briefingLoading ? "animate-pulse" : ""}`} />
            Briefing
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-[rgba(255,69,58,0.08)] border border-[rgba(255,69,58,0.2)]">
          <p className="text-xs text-[#FF453A]">{error}</p>
        </div>
      )}

      {/* Briefing */}
      {briefing && (
        <div className="border border-[rgba(255,255,255,0.08)] rounded-xl bg-[#0A0A0A] p-4">
          <div className="flex items-center gap-2 mb-3">
            <Terminal className="w-4 h-4 text-[#DA4E24]" />
            <h3 className="font-heading text-xs text-[#DA4E24] tracking-widest uppercase">Ops Briefing</h3>
          </div>
          <div className="text-xs text-[rgba(255,255,255,0.6)] leading-relaxed">
            <MarkdownContent content={briefing} />
          </div>
        </div>
      )}

      {/* Health Status Cards */}
      {health && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {Object.entries(health.tables || {}).map(([table, info]) => (
            <div key={table} className="border border-[rgba(255,255,255,0.08)] rounded-xl bg-[#0A0A0A] p-4">
              <div className="flex items-center gap-2 mb-2">
                <div className={`w-2 h-2 rounded-full ${info.reachable ? "bg-[#34C759]" : "bg-[#FF453A]"}`} />
                <span className="text-xs font-heading text-[rgba(255,255,255,0.5)] uppercase tracking-wider">
                  {table.replace(/_/g, " ")}
                </span>
              </div>
              <div className="text-xl font-heading font-bold text-white">{info.rowCount}</div>
              <div className="text-[10px] text-[rgba(255,255,255,0.5)]">
                {info.reachable ? "connected" : "unreachable"}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Standup Summary */}
      {standup && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="space-y-4">
            {/* Agent Actions (24h) — primary metrics */}
            {standup.metrics.agentActions && (
              <div className="border border-[rgba(255,255,255,0.08)] rounded-xl bg-[#0A0A0A] p-4">
                <h3 className="font-heading text-xs text-[#DA4E24] tracking-widest uppercase mb-3">Agent Actions (24h)</h3>
                <div className="grid grid-cols-4 gap-2">
                  <div className="text-center py-2 rounded-lg bg-[rgba(255,255,255,0.02)]">
                    <div className="font-heading text-lg text-white">{standup.metrics.agentActions.total}</div>
                    <div className="text-[9px] text-[rgba(255,255,255,0.5)] font-heading uppercase">Total</div>
                  </div>
                  <div className="text-center py-2 rounded-lg bg-[rgba(255,255,255,0.02)]">
                    <div className="font-heading text-lg text-[#34C759]">{standup.metrics.agentActions.success}</div>
                    <div className="text-[9px] text-[rgba(255,255,255,0.5)] font-heading uppercase">Success</div>
                  </div>
                  <div className="text-center py-2 rounded-lg bg-[rgba(255,255,255,0.02)]">
                    <div className="font-heading text-lg text-[#FF453A]">{standup.metrics.agentActions.failure}</div>
                    <div className="text-[9px] text-[rgba(255,255,255,0.5)] font-heading uppercase">Failed</div>
                  </div>
                  <div className="text-center py-2 rounded-lg bg-[rgba(255,255,255,0.02)]">
                    <div className="font-heading text-lg text-[#FFD60A]">{standup.metrics.agentActions.pending}</div>
                    <div className="text-[9px] text-[rgba(255,255,255,0.5)] font-heading uppercase">Pending</div>
                  </div>
                </div>
              </div>
            )}

            {/* Task Pipeline */}
            {standup.metrics.taskCounts && (
              <div className="border border-[rgba(255,255,255,0.08)] rounded-xl bg-[#0A0A0A] p-4">
                <h3 className="font-heading text-xs text-[#DA4E24] tracking-widest uppercase mb-3">Task Pipeline</h3>
                <div className="grid grid-cols-4 gap-2">
                  <div className="text-center py-2 rounded-lg bg-[rgba(255,255,255,0.02)]">
                    <div className="font-heading text-lg text-white">{standup.metrics.taskCounts.inbox}</div>
                    <div className="text-[9px] text-[rgba(255,255,255,0.5)] font-heading uppercase">Inbox</div>
                  </div>
                  <div className="text-center py-2 rounded-lg bg-[rgba(255,255,255,0.02)]">
                    <div className="font-heading text-lg text-[#DA4E24]">{standup.metrics.taskCounts.in_progress}</div>
                    <div className="text-[9px] text-[rgba(255,255,255,0.5)] font-heading uppercase">Active</div>
                  </div>
                  <div className="text-center py-2 rounded-lg bg-[rgba(255,255,255,0.02)]">
                    <div className="font-heading text-lg text-[#FFD60A]">{standup.metrics.taskCounts.review}</div>
                    <div className="text-[9px] text-[rgba(255,255,255,0.5)] font-heading uppercase">Review</div>
                  </div>
                  <div className="text-center py-2 rounded-lg bg-[rgba(255,255,255,0.02)]">
                    <div className="font-heading text-lg text-[#34C759]">{standup.metrics.taskCounts.done}</div>
                    <div className="text-[9px] text-[rgba(255,255,255,0.5)] font-heading uppercase">Done</div>
                  </div>
                </div>
              </div>
            )}

            {/* Queue Depth + Ops Metrics */}
            <div className="border border-[rgba(255,255,255,0.08)] rounded-xl bg-[#0A0A0A] p-4">
              <h3 className="font-heading text-xs text-[#DA4E24] tracking-widest uppercase mb-3">Queue Depth</h3>
              <div className="grid grid-cols-2 gap-3">
                <div className="text-center py-3 rounded-lg bg-[rgba(255,255,255,0.02)]">
                  <div className="font-heading text-2xl text-white">{standup.metrics.queueDepth.queued}</div>
                  <div className="text-[10px] text-[rgba(255,255,255,0.5)] font-heading uppercase">Queued</div>
                </div>
                <div className="text-center py-3 rounded-lg bg-[rgba(255,255,255,0.02)]">
                  <div className="font-heading text-2xl text-[#FFD60A]">{standup.metrics.queueDepth.running}</div>
                  <div className="text-[10px] text-[rgba(255,255,255,0.5)] font-heading uppercase">Running</div>
                </div>
              </div>
            </div>

            {/* Extra Metrics */}
            <div className="grid grid-cols-3 gap-3">
              <div className="border border-[rgba(255,255,255,0.08)] rounded-xl bg-[#0A0A0A] p-4 text-center">
                <Zap className="w-4 h-4 text-[rgba(255,255,255,0.3)] mx-auto mb-1" />
                <div className="font-heading text-lg text-white">{standup.metrics.eventsInWindow}</div>
                <div className="text-[10px] text-[rgba(255,255,255,0.5)]">Events</div>
              </div>
              <div className="border border-[rgba(255,255,255,0.08)] rounded-xl bg-[#0A0A0A] p-4 text-center">
                <Brain className="w-4 h-4 text-[rgba(255,255,255,0.3)] mx-auto mb-1" />
                <div className="font-heading text-lg text-white">{standup.metrics.memoriesInWindow}</div>
                <div className="text-[10px] text-[rgba(255,255,255,0.5)]">Memories</div>
              </div>
              <div className="border border-[rgba(255,255,255,0.08)] rounded-xl bg-[#0A0A0A] p-4 text-center">
                <ListTodo className="w-4 h-4 text-[rgba(255,255,255,0.3)] mx-auto mb-1" />
                <div className="font-heading text-lg text-white">
                  {standup.metrics.taskCounts ? standup.metrics.taskCounts.inbox + standup.metrics.taskCounts.in_progress + standup.metrics.taskCounts.review + standup.metrics.taskCounts.done : 0}
                </div>
                <div className="text-[10px] text-[rgba(255,255,255,0.5)]">Tasks</div>
              </div>
            </div>
          </div>

          <div className="space-y-4">
            {/* Highlights */}
            <div className="border border-[rgba(255,255,255,0.08)] rounded-xl bg-[#0A0A0A] p-4">
              <h3 className="font-heading text-xs text-[#DA4E24] tracking-widest uppercase mb-3">Highlights</h3>
              <div className="space-y-1.5">
                {standup.highlights.map((h, i) => (
                  <p key={i} className="text-xs text-[rgba(255,255,255,0.5)]">{h}</p>
                ))}
              </div>
            </div>

            {/* Recent Agent Actions */}
            <div className="border border-[rgba(255,255,255,0.08)] rounded-xl bg-[#0A0A0A] p-4">
              <h3 className="font-heading text-xs text-[#DA4E24] tracking-widest uppercase mb-3">Recent Agent Actions</h3>
              <div className="space-y-2">
                {(!standup.recentActions || standup.recentActions.length === 0) ? (
                  <p className="text-xs text-[rgba(255,255,255,0.45)] text-center py-4">No agent actions yet</p>
                ) : (
                  standup.recentActions.slice(0, 10).map((action) => (
                    <div key={action.id} className="flex items-start gap-2 py-1.5">
                      {statusIcon(action.status === "success" ? "succeeded" : action.status === "failure" ? "failed" : action.status)}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] text-[#DA4E24] font-heading">{action.agent}</span>
                          {action.category && (
                            <span className="text-[10px] text-[rgba(255,255,255,0.45)] font-heading">{action.category}</span>
                          )}
                          <span className="text-[10px] text-[rgba(255,255,255,0.35)] ml-auto">
                            {new Date(action.created_at).toLocaleTimeString()}
                          </span>
                        </div>
                        <p className="text-xs text-[rgba(255,255,255,0.5)] truncate">{action.action}</p>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Recent Events */}
            <div className="border border-[rgba(255,255,255,0.08)] rounded-xl bg-[#0A0A0A] p-4">
              <h3 className="font-heading text-xs text-[#DA4E24] tracking-widest uppercase mb-3">Ops Events</h3>
              <div className="space-y-2">
                {standup.recentEvents.length === 0 ? (
                  <p className="text-xs text-[rgba(255,255,255,0.45)] text-center py-4">No events yet</p>
                ) : (
                  standup.recentEvents.slice(0, 6).map((event) => (
                    <div key={event.id} className="flex items-start gap-2 py-1.5">
                      <FileText className="w-3 h-3 text-[rgba(255,255,255,0.2)] mt-0.5 shrink-0" />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] text-[#DA4E24] font-heading">{event.kind}</span>
                          <span className="text-[10px] text-[rgba(255,255,255,0.35)]">
                            {new Date(event.created_at).toLocaleTimeString()}
                          </span>
                        </div>
                        <p className="text-xs text-[rgba(255,255,255,0.5)] truncate">{event.summary || event.title}</p>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Fallback */}
      {!standup && !error && (
        <div className="border border-[rgba(255,255,255,0.08)] rounded-xl p-12 text-center">
          <Cpu className="w-8 h-8 text-[rgba(255,255,255,0.15)] mx-auto mb-3" />
          <p className="text-sm text-[rgba(255,255,255,0.5)]">
            Run the SQL migration, then click &quot;Heartbeat&quot; to initialize the Ops Kernel.
          </p>
        </div>
      )}
    </div>
  );
}
