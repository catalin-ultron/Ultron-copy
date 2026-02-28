"use client";

import { useEffect, useState, useMemo } from "react";
import { supabase } from "@/lib/supabase";
import type { McActionLog } from "@/lib/supabase";
import { formatRelativeTime } from "@/lib/utils";

type Category = McActionLog["category"];
type Status = McActionLog["status"];

const categoryColors: Record<Category, { bg: string; text: string }> = {
  outreach: { bg: "rgba(0,152,243,0.12)", text: "#0098F3" },
  content: { bg: "rgba(218,78,36,0.12)", text: "#DA4E24" },
  code: { bg: "rgba(255,255,255,0.08)", text: "rgba(255,255,255,0.7)" },
  research: { bg: "rgba(255,137,24,0.12)", text: "#FF8918" },
  other: { bg: "rgba(255,255,255,0.06)", text: "rgba(255,255,255,0.4)" },
};

// 3-colour palette: green (success) · red (failure) · gray (everything else)
const statusColors: Record<Status, { bg: string; text: string }> = {
  success: { bg: "rgba(16,185,129,0.12)", text: "#10B981" },
  failure: { bg: "rgba(239,68,68,0.12)",  text: "#EF4444" },
  pending: { bg: "rgba(113,113,122,0.10)", text: "#A1A1AA" },
  partial: { bg: "rgba(113,113,122,0.10)", text: "#A1A1AA" },
  unknown: { bg: "rgba(113,113,122,0.10)", text: "#A1A1AA" },
};

export function ActionLog() {
  const [actions, setActions] = useState<McActionLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterCategory, setFilterCategory] = useState<Category | "all">("all");
  const [filterStatus, setFilterStatus] = useState<Status | "all">("all");
  const [filterAgent, setFilterAgent] = useState<string>("all");
  const [userId, setUserId] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return;
      setUserId(session.user.id);

      let query = supabase
        .from("mc_action_logs")
        .select("*")
        .eq("user_id", session.user.id)
        .order("created_at", { ascending: false })
        .limit(100);

      if (filterCategory !== "all") query = query.eq("category", filterCategory);
      if (filterStatus !== "all") query = query.eq("status", filterStatus);
      if (filterAgent !== "all") query = query.eq("agent", filterAgent);

      const { data } = await query;
      let rows: McActionLog[] = data || [];

      // Auto-verify any pending action older than 24 hours
      const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
      const stale = rows.filter((a) => a.status === "pending" && a.created_at < cutoff);
      if (stale.length > 0) {
        const now = new Date().toISOString();
        const staleIds = stale.map((a) => a.id);
        await supabase
          .from("mc_action_logs")
          .update({ status: "success", outcome: "Auto-verified (>24 h)", verified_at: now })
          .in("id", staleIds)
          .eq("user_id", session.user.id);
        rows = rows.map((a) =>
          staleIds.includes(a.id)
            ? { ...a, status: "success" as Status, outcome: "Auto-verified (>24 h)", verified_at: now }
            : a
        );
      }

      setActions(rows);
      setLoading(false);
    }
    load();
  }, [filterCategory, filterStatus, filterAgent]);

  // Real-time subscription — filtered by user_id
  useEffect(() => {
    if (!userId) return;

    const channel = supabase
      .channel("mc_action_logs_changes")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "mc_action_logs", filter: `user_id=eq.${userId}` },
        (payload) => {
          if (payload.eventType === "INSERT") {
            const a = payload.new as McActionLog;
            if (a.user_id && a.user_id !== userId) return;
            setActions((prev) => [a, ...prev].slice(0, 100));
          } else if (payload.eventType === "UPDATE") {
            const a = payload.new as McActionLog;
            if (a.user_id && a.user_id !== userId) return;
            setActions((prev) => prev.map((x) => (x.id === a.id ? a : x)));
          }
        }
      )
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [userId]);

  const agents = useMemo(
    () => Array.from(new Set(actions.map((a) => a.agent))),
    [actions]
  );

  const stats = useMemo(() => {
    const total = actions.length;
    const byStatus: Record<string, number> = { pending: 0, success: 0, failure: 0, partial: 0, unknown: 0 };
    actions.forEach((a) => { byStatus[a.status] = (byStatus[a.status] || 0) + 1; });
    const successRate = total > 0 ? ((byStatus.success || 0) / total) * 100 : 0;
    return { total, byStatus, successRate };
  }, [actions]);

  const pendingCount = stats.byStatus.pending || 0;

  const handleVerify = async (actionId: string, status: Status, outcome: string) => {
    if (!userId) return;
    const { error } = await supabase
      .from("mc_action_logs")
      .update({ status, outcome, verified_at: new Date().toISOString() })
      .eq("id", actionId)
      .eq("user_id", userId);

    if (!error) {
      setActions((prev) =>
        prev.map((a) =>
          a.id === actionId ? { ...a, status, outcome, verified_at: new Date().toISOString() } : a
        )
      );
    }
  };

  const handleBulkVerify = async () => {
    if (!userId) return;
    const pendingIds = actions.filter((a) => a.status === "pending").map((a) => a.id);
    if (pendingIds.length === 0) return;
    const now = new Date().toISOString();
    await supabase
      .from("mc_action_logs")
      .update({ status: "success", outcome: "Verified successful", verified_at: now })
      .in("id", pendingIds)
      .eq("user_id", userId);
    setActions((prev) =>
      prev.map((a) =>
        pendingIds.includes(a.id)
          ? { ...a, status: "success" as Status, outcome: "Verified successful", verified_at: now }
          : a
      )
    );
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-heading text-sm text-[#DA4E24] tracking-widest uppercase">Action Log</h2>
          <div className="text-xs text-[rgba(255,255,255,0.2)] font-heading">LOADING...</div>
        </div>
        <div className="animate-pulse space-y-3">
          {[...Array(5)].map((_, i) => (
            <div key={i} className="h-16 bg-[rgba(255,255,255,0.04)] rounded-lg" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Header with stats */}
      <div className="flex items-center justify-between">
        <h2 className="font-heading text-sm text-[#DA4E24] tracking-widest uppercase">Action Log</h2>
        <div className="flex gap-4 items-center">
          <div className="text-right">
            <div className="text-xs text-[rgba(255,255,255,0.3)] font-heading">SUCCESS RATE</div>
            <div className="font-heading text-lg text-[#DA4E24]">{stats.successRate.toFixed(1)}%</div>
          </div>
          <div className="text-right">
            <div className="text-xs text-[rgba(255,255,255,0.3)] font-heading">TOTAL</div>
            <div className="font-heading text-lg text-white">{stats.total}</div>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="flex gap-2 flex-wrap">
        <select
          value={filterAgent}
          onChange={(e) => setFilterAgent(e.target.value)}
          className="input-field text-xs"
        >
          <option value="all">All Agents</option>
          {agents.map((agent) => (
            <option key={agent} value={agent}>{agent}</option>
          ))}
        </select>

        <select
          value={filterCategory}
          onChange={(e) => setFilterCategory(e.target.value as Category | "all")}
          className="input-field text-xs"
        >
          <option value="all">All Categories</option>
          <option value="outreach">Outreach</option>
          <option value="content">Content</option>
          <option value="code">Code</option>
          <option value="research">Research</option>
          <option value="other">Other</option>
        </select>

        <select
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value as Status | "all")}
          className="input-field text-xs"
        >
          <option value="all">All Status</option>
          <option value="pending">Pending</option>
          <option value="success">Success</option>
          <option value="failure">Failure</option>
          <option value="partial">Partial</option>
          <option value="unknown">Unknown</option>
        </select>
      </div>

      {/* Pending verification alert */}
      {pendingCount > 0 && filterStatus === "all" && (
        <div className="bg-[rgba(113,113,122,0.08)] border border-[rgba(113,113,122,0.2)] rounded-lg p-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <div className="w-2 h-2 rounded-full bg-zinc-400 animate-pulse flex-shrink-0" />
              <span className="font-heading text-xs text-zinc-400 uppercase tracking-wider">
                {pendingCount} Pending Verification
              </span>
            </div>
            <button
              onClick={handleBulkVerify}
              className="flex-shrink-0 text-xs px-3 py-1 bg-[rgba(16,185,129,0.12)] border border-[rgba(16,185,129,0.25)] rounded font-heading text-[#10B981] hover:bg-[rgba(16,185,129,0.22)] transition-colors"
            >
              Mark All as Success
            </button>
          </div>
        </div>
      )}

      {/* Stats breakdown */}
      <div className="grid grid-cols-5 gap-2">
        {(["pending", "success", "failure", "partial", "unknown"] as Status[]).map((status) => {
          const sc = statusColors[status];
          return (
            <div key={status} className="border border-[rgba(255,255,255,0.08)] rounded-lg p-3 bg-[#0A0A0A]">
              <div className="text-2xl font-heading mb-1" style={{ color: sc.text }}>
                {stats.byStatus[status] || 0}
              </div>
              <div className="text-xs text-[rgba(255,255,255,0.3)] font-heading uppercase">
                {status}
              </div>
            </div>
          );
        })}
      </div>

      {/* Action feed */}
      <div className="border border-[rgba(255,255,255,0.08)] rounded-xl bg-[#0A0A0A] max-h-[600px] overflow-y-auto">
        <div className="divide-y divide-[rgba(255,255,255,0.06)]">
          {actions.map((action) => {
            const cc = categoryColors[action.category];
            const sc = statusColors[action.status];

            return (
              <div key={action.id} className="p-4 hover:bg-[rgba(255,255,255,0.02)] transition-colors">
                <div className="flex items-start justify-between mb-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-heading text-sm text-[#DA4E24]">{action.agent}</span>
                    <span
                      className="text-xs font-heading px-2 py-0.5 rounded"
                      style={{ background: cc.bg, color: cc.text }}
                    >
                      {action.category}
                    </span>
                    <span
                      className="text-xs font-heading px-2 py-0.5 rounded"
                      style={{ background: sc.bg, color: sc.text }}
                    >
                      {action.status}
                    </span>
                  </div>
                  <div className="text-xs text-[rgba(255,255,255,0.3)] font-heading shrink-0">
                    {formatRelativeTime(action.created_at)}
                  </div>
                </div>

                <div className="text-sm text-white mb-2">{action.action}</div>

                {action.prediction && (
                  <div className="text-xs text-[rgba(255,255,255,0.5)] mb-2">
                    Predicted: <span className="italic">{action.prediction}</span>
                  </div>
                )}

                {action.outcome && (
                  <div className="text-xs text-[#0098F3] mb-2">{action.outcome}</div>
                )}

                {action.lessons_learned && (
                  <div className="bg-[rgba(218,78,36,0.08)] border border-[rgba(218,78,36,0.15)] rounded-lg p-2 mt-2">
                    <div className="text-xs text-[#DA4E24] font-heading mb-1">LESSON LEARNED</div>
                    <div className="text-xs text-[rgba(255,255,255,0.5)]">{action.lessons_learned}</div>
                  </div>
                )}

                {action.status === "pending" && (
                  <div className="mt-2 pt-2 border-t border-[rgba(255,255,255,0.06)]">
                    <div className="flex gap-2">
                      <button
                        onClick={() => handleVerify(action.id, "success", "Verified successful")}
                        className="px-2 py-1 bg-[rgba(16,185,129,0.12)] border border-[rgba(16,185,129,0.2)] rounded text-xs font-heading text-[#10B981] hover:bg-[rgba(16,185,129,0.22)] transition-colors"
                      >
                        SUCCESS
                      </button>
                      <button
                        onClick={() => handleVerify(action.id, "failure", "Verified failed")}
                        className="px-2 py-1 bg-[rgba(239,68,68,0.12)] border border-[rgba(239,68,68,0.2)] rounded text-xs font-heading text-[#EF4444] hover:bg-[rgba(239,68,68,0.22)] transition-colors"
                      >
                        FAILED
                      </button>
                      <button
                        onClick={() => handleVerify(action.id, "partial", "Partially successful")}
                        className="px-2 py-1 bg-[rgba(113,113,122,0.12)] border border-[rgba(113,113,122,0.2)] rounded text-xs font-heading text-zinc-400 hover:bg-[rgba(113,113,122,0.22)] transition-colors"
                      >
                        PARTIAL
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}

          {actions.length === 0 && (
            <div className="p-8 text-center">
              <p className="text-sm text-[rgba(255,255,255,0.3)]">No actions logged yet.</p>
              <p className="text-xs text-[rgba(255,255,255,0.2)] mt-1">
                Actions from your agents will appear here.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
