"use client";

import { useEffect, useState, useCallback, useMemo } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { Deal } from "@/lib/supabase";
import DealPipeline from "@/components/DealPipeline";
import { DEMO_DEALS, isDemoDismissed, dismissDemo } from "@/lib/demo-data";
import { formatCurrency } from "@/lib/utils";
import {
  DollarSign,
  TrendingUp,
  Target,
  Repeat,
  Receipt,
  AlertCircle,
  BarChart3,
  Clock,
  Zap,
  AlertTriangle,
  Activity,
} from "lucide-react";

type RevenueMetrics = {
  mrr: number;
  arr: number;
  totalCollected: number;
  outstanding: number;
  activeSubscriptions: number;
  pastDueSubscriptions: number;
};

export default function DealsPage() {
  const [deals, setDeals] = useState<Deal[]>([]);
  const [loading, setLoading] = useState(true);
  const [usingDemo, setUsingDemo] = useState(false);
  const [revenue, setRevenue] = useState<RevenueMetrics | null>(null);

  const [userId, setUserId] = useState<string | null>(null);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session) setUserId(session.user.id);
    });
  }, []);

  const fetchDeals = useCallback(async () => {
    if (!userId) { setLoading(false); return; }

    const { data } = await supabase
      .from("deals")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false });

    if (data && data.length > 0) {
      setDeals(data);
      setUsingDemo(false);
    } else if (!isDemoDismissed("deals")) {
      setDeals(DEMO_DEALS);
      setUsingDemo(true);
    } else {
      setDeals([]);
      setUsingDemo(false);
    }
    setLoading(false);
  }, [userId]);

  const fetchRevenue = useCallback(async () => {
    try {
      const res = await fetch("/api/stripe/deals");
      if (res.ok) {
        const data = await res.json();
        if (data.mrr !== undefined) setRevenue(data);
      }
    } catch { /* Stripe not configured — use demo */ }
  }, []);

  useEffect(() => {
    fetchDeals();
    fetchRevenue();
  }, [fetchDeals, fetchRevenue]);

  // ─── Computed Metrics ─────────────────────────────────────────────────────

  const metrics = useMemo(() => {
    const active = deals.filter((d) => !["won", "lost"].includes(d.stage));
    const won = deals.filter((d) => d.stage === "won");
    const lost = deals.filter((d) => d.stage === "lost");

    const totalPipeline = active.reduce((sum, d) => sum + (Number(d.value) || 0), 0);
    const weightedPipeline = active.reduce((sum, d) => sum + (Number(d.value) || 0) * (d.probability / 100), 0);
    const wonValue = won.reduce((sum, d) => sum + (Number(d.value) || 0), 0);
    const lostValue = lost.reduce((sum, d) => sum + (Number(d.value) || 0), 0);

    // Win rate
    const closed = won.length + lost.length;
    const winRate = closed > 0 ? Math.round((won.length / closed) * 100) : 0;

    // Average deal value
    const allWithValue = deals.filter((d) => Number(d.value) > 0);
    const avgDealValue = allWithValue.length > 0
      ? allWithValue.reduce((sum, d) => sum + (Number(d.value) || 0), 0) / allWithValue.length
      : 0;

    // Average cycle time (won deals)
    let avgCycleTime = 0;
    if (won.length > 0) {
      const cycleTimes = won.map((d) => {
        const created = new Date(d.created_at).getTime();
        const updated = new Date(d.updated_at).getTime();
        return Math.max(1, Math.round((updated - created) / (1000 * 60 * 60 * 24)));
      });
      avgCycleTime = Math.round(cycleTimes.reduce((s, t) => s + t, 0) / cycleTimes.length);
    }

    // Pipeline velocity = (deals * avg value * win rate) / cycle time
    const velocity = avgCycleTime > 0
      ? (active.length * avgDealValue * (winRate / 100)) / avgCycleTime
      : 0;

    // Stalled deals (no update in 14+ days)
    const fourteenDaysAgo = Date.now() - 14 * 86400000;
    const stalled = active.filter((d) => new Date(d.updated_at).getTime() < fourteenDaysAgo);
    const stalledValue = stalled.reduce((sum, d) => sum + (Number(d.value) || 0), 0);

    // Revenue at risk (stalled + early stage high-value)
    const atRisk = active.filter((d) => {
      const isStalled = new Date(d.updated_at).getTime() < fourteenDaysAgo;
      const isEarlyHighValue = ["discovery", "proposal"].includes(d.stage) && (Number(d.value) || 0) > avgDealValue;
      return isStalled || isEarlyHighValue;
    });
    const revenueAtRisk = atRisk.reduce((sum, d) => sum + (Number(d.value) || 0), 0);

    // Forecast confidence (weighted pipeline / total pipeline)
    const forecastConfidence = totalPipeline > 0 ? Math.round((weightedPipeline / totalPipeline) * 100) : 0;

    // Stage distribution
    const stages = ["discovery", "proposal", "negotiation", "verbal", "contract"];
    const stageDistribution = stages.map((stage) => {
      const stageDeals = deals.filter((d) => d.stage === stage);
      const stageValue = stageDeals.reduce((sum, d) => sum + (Number(d.value) || 0), 0);
      return { stage, count: stageDeals.length, value: stageValue };
    });

    return {
      totalPipeline,
      weightedPipeline,
      wonValue,
      wonCount: won.length,
      lostValue,
      lostCount: lost.length,
      winRate,
      avgDealValue,
      avgCycleTime,
      velocity,
      stalledCount: stalled.length,
      stalledValue,
      revenueAtRisk,
      forecastConfidence,
      totalDeals: deals.length,
      activeDeals: active.length,
      stageDistribution,
    };
  }, [deals]);

  if (loading) {
    return (
      <div className="p-6 lg:p-8">
        <div className="animate-pulse space-y-4">
          <div className="h-8 bg-surface rounded w-32" />
          <div className="h-96 bg-surface rounded-xl" />
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 lg:p-8 space-y-6">
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-heading font-bold text-white">Deal Pipeline</h1>
          <p className="text-text-secondary text-sm mt-1">
            Track and manage your sales pipeline with Deal Closer
          </p>
        </div>
        {!revenue && (
          <button
            onClick={() => window.open("https://dashboard.stripe.com/apikeys", "_blank")}
            className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium bg-[rgba(255,255,255,0.06)] border border-[rgba(255,255,255,0.1)] text-white hover:bg-[rgba(255,255,255,0.1)] hover:border-[rgba(255,255,255,0.2)] transition-all"
          >
            <DollarSign className="w-4 h-4 text-[#DA4E24]" />
            Connect Stripe
          </button>
        )}
      </div>

      {/* Demo banner */}
      {usingDemo && (
        <div className="flex items-center justify-between rounded-xl border border-[#DA4E24]/30 bg-[#DA4E24]/5 px-4 py-3">
          <p className="text-sm text-[rgba(255,255,255,0.80)]">
            <span className="font-heading font-semibold text-[#DA4E24]">Demo data</span> — sample deals to help you explore. They disappear when you add your own.
          </p>
          <div className="flex items-center gap-2 shrink-0 ml-4">
            <Link
              href="/dashboard/chat?department=sales"
              className="text-xs text-white bg-[#DA4E24] hover:bg-[#DA4E24]/80 rounded-lg px-3 py-1.5 transition-colors font-medium"
            >
              Start closing deals
            </Link>
            <button
              onClick={() => { dismissDemo("deals"); setUsingDemo(false); setDeals([]); }}
              className="text-xs text-[rgba(255,255,255,0.4)] hover:text-white transition-colors px-2 py-1.5"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      <>
          {/* ─── Revenue headline ───────────────────────────────────────────── */}
          <div className="bg-[rgba(255,255,255,0.02)] border border-[rgba(255,255,255,0.06)] rounded-xl p-5">
            <div className="flex flex-col sm:flex-row sm:items-end gap-4 sm:gap-8">
              <div>
                <p className="text-[11px] text-[rgba(255,255,255,0.85)] uppercase tracking-wider font-heading font-semibold mb-1">Revenue</p>
                <p className="text-3xl font-heading font-bold text-white">
                  {formatCurrency(metrics.wonValue)}
                </p>
                <div className="flex items-center gap-3 mt-1.5">
                  {metrics.wonCount > 0 && (
                    <span className="text-xs text-[rgba(255,255,255,0.60)]">
                      {metrics.wonCount} deal{metrics.wonCount !== 1 ? "s" : ""} closed
                    </span>
                  )}
                  {metrics.winRate > 0 && (
                    <span className="text-xs text-emerald-400 bg-emerald-400/10 px-1.5 py-0.5 rounded">
                      {metrics.winRate}% win rate
                    </span>
                  )}
                </div>
              </div>
              <div className="flex-1 grid grid-cols-2 sm:grid-cols-4 gap-3">
                <MetricMini label="Stalled Deals" value={String(metrics.stalledCount)} />
                <MetricMini label="Revenue at Risk" value={formatCurrency(metrics.revenueAtRisk)} />
                <MetricMini label="Win Rate" value={`${metrics.winRate}%`} />
                <MetricMini label="Avg Cycle" value={metrics.avgCycleTime > 0 ? `${metrics.avgCycleTime}d` : "N/A"} />
              </div>
            </div>
          </div>

          {/* ─── Pipeline summary row ──────────────────────────────────────── */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <MetricCard
              icon={<DollarSign className="w-5 h-5 text-[#DA4E24]" />}
              iconBg="bg-[rgba(218,78,36,0.1)] border-[rgba(218,78,36,0.2)]"
              label="Total Pipeline"
              value={formatCurrency(metrics.totalPipeline)}
            />
            <MetricCard
              icon={<TrendingUp className="w-5 h-5 text-[rgba(255,255,255,0.7)]" />}
              iconBg="bg-[rgba(255,255,255,0.06)] border-[rgba(255,255,255,0.08)]"
              label="Weighted Pipeline"
              value={formatCurrency(metrics.weightedPipeline)}
            />
            <MetricCard
              icon={<Target className="w-5 h-5 text-[#22C55E]" />}
              iconBg="bg-[rgba(34,197,94,0.1)] border-[rgba(34,197,94,0.2)]"
              label="Won"
              value={`${formatCurrency(metrics.wonValue)} (${metrics.wonCount})`}
            />
          </div>

          {/* ─── Forecast + Pipeline Health ─────────────────────────────────── */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Forecast */}
            <div className="bg-[rgba(255,255,255,0.02)] border border-[rgba(255,255,255,0.06)] rounded-xl p-5">
              <h3 className="text-sm font-heading font-semibold text-white mb-1">Forecast vs Target</h3>
              <p className="text-[11px] text-[rgba(255,255,255,0.60)] mb-4">Pipeline confidence and projected revenue</p>
              <div className="grid grid-cols-3 gap-3 mb-5">
                <div className="bg-[rgba(255,255,255,0.03)] rounded-lg p-3 border border-[rgba(255,255,255,0.04)]">
                  <p className="text-[11px] text-[rgba(255,255,255,0.85)] font-heading mb-1">Attainment</p>
                  <p className="text-lg font-heading font-bold text-white">
                    {metrics.winRate}%
                  </p>
                  <p className="text-[10px] text-[rgba(255,255,255,0.60)]">closed won rate</p>
                </div>
                <div className="bg-[rgba(255,255,255,0.03)] rounded-lg p-3 border border-[rgba(255,255,255,0.04)]">
                  <p className="text-[11px] text-[rgba(255,255,255,0.85)] font-heading mb-1">Weighted Pipeline</p>
                  <p className="text-lg font-heading font-bold text-white">
                    {formatCurrency(metrics.weightedPipeline)}
                  </p>
                  <p className="text-[10px] text-[rgba(255,255,255,0.60)]">
                    vs {formatCurrency(metrics.totalPipeline - metrics.weightedPipeline)} remaining
                  </p>
                </div>
                <div className="bg-[rgba(255,255,255,0.03)] rounded-lg p-3 border border-[rgba(255,255,255,0.04)]">
                  <p className="text-[11px] text-[rgba(255,255,255,0.85)] font-heading mb-1">Forecast Confidence</p>
                  <p className="text-lg font-heading font-bold text-white">
                    {metrics.forecastConfidence}%
                  </p>
                  <p className="text-[10px] text-[rgba(255,255,255,0.60)]">probability-weighted</p>
                </div>
              </div>

              {/* Stage funnel bars */}
              <div className="space-y-2">
                {metrics.stageDistribution.map((s) => {
                  const pct = metrics.totalPipeline > 0 ? (s.value / metrics.totalPipeline) * 100 : 0;
                  return (
                    <div key={s.stage} className="flex items-center gap-3">
                      <span className="text-[10px] text-[rgba(255,255,255,0.85)] font-heading w-20 capitalize truncate">{s.stage}</span>
                      <div className="flex-1 h-5 bg-[rgba(255,255,255,0.03)] rounded overflow-hidden relative">
                        <div
                          className="h-full bg-[rgba(218,78,36,0.25)] rounded transition-all"
                          style={{ width: `${Math.max(pct, 2)}%` }}
                        />
                        <span className="absolute right-2 top-0.5 text-[10px] text-[rgba(255,255,255,0.60)]">
                          {s.count} · {formatCurrency(s.value)}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Pipeline Health */}
            <div className="bg-[rgba(255,255,255,0.02)] border border-[rgba(255,255,255,0.06)] rounded-xl p-5">
              <h3 className="text-sm font-heading font-semibold text-white mb-1">Pipeline Health</h3>
              <p className="text-[11px] text-[rgba(255,255,255,0.60)] mb-4">Key signals and velocity metrics</p>
              <div className="grid grid-cols-2 gap-3 mb-4">
                <HealthCard
                  icon={<Activity className="w-3.5 h-3.5" />}
                  label="Pipeline Velocity"
                  value={formatCurrency(metrics.velocity)}
                  sub="per day"
                />
                <HealthCard
                  icon={<Clock className="w-3.5 h-3.5" />}
                  label="Avg Cycle Time"
                  value={metrics.avgCycleTime > 0 ? `${metrics.avgCycleTime} days` : "N/A"}
                  sub="to close"
                />
                <HealthCard
                  icon={<Zap className="w-3.5 h-3.5" />}
                  label="Avg Deal Value"
                  value={formatCurrency(metrics.avgDealValue)}
                  sub={`${metrics.totalDeals} total deals`}
                />
                <HealthCard
                  icon={<AlertTriangle className="w-3.5 h-3.5" />}
                  label="At Risk"
                  value={formatCurrency(metrics.stalledValue)}
                  sub={`${metrics.stalledCount} stalled deal${metrics.stalledCount !== 1 ? "s" : ""}`}
                  danger={metrics.stalledCount > 0}
                />
              </div>

              {/* Stripe revenue */}
              <div className="border-t border-[rgba(255,255,255,0.06)] my-4" />
              <div className="flex items-center justify-between mb-3">
                <p className="text-[11px] text-[rgba(255,255,255,0.85)] uppercase tracking-wider font-heading font-semibold">Stripe Revenue</p>
                {!revenue && (
                  <button
                    onClick={() => window.open("https://dashboard.stripe.com/apikeys", "_blank")}
                    className="text-[10px] text-[#DA4E24] hover:text-[#DA4E24]/80 font-medium transition-colors"
                  >
                    Connect Stripe
                  </button>
                )}
              </div>
              {(() => {
                const r = revenue || { mrr: 4200, arr: 50400, totalCollected: 18750, outstanding: 6200, activeSubscriptions: 12, pastDueSubscriptions: 1 };
                const isDemo = !revenue;
                return (
                  <div className={isDemo ? "opacity-60" : ""}>
                    <div className="grid grid-cols-2 gap-3">
                      <HealthCard
                        icon={<Repeat className="w-3.5 h-3.5" />}
                        label="MRR"
                        value={formatCurrency(r.mrr)}
                        sub={`ARR ${formatCurrency(r.arr)}`}
                      />
                      <HealthCard
                        icon={<BarChart3 className="w-3.5 h-3.5" />}
                        label="Collected (30d)"
                        value={formatCurrency(r.totalCollected)}
                        sub={`${r.activeSubscriptions} active subs`}
                      />
                      <HealthCard
                        icon={<Receipt className="w-3.5 h-3.5" />}
                        label="Outstanding"
                        value={formatCurrency(r.outstanding)}
                        sub="unpaid invoices"
                      />
                      <HealthCard
                        icon={r.pastDueSubscriptions > 0 ? <AlertCircle className="w-3.5 h-3.5" /> : <Target className="w-3.5 h-3.5" />}
                        label="Subscriptions"
                        value={String(r.activeSubscriptions)}
                        sub={r.pastDueSubscriptions > 0 ? `${r.pastDueSubscriptions} past due` : "all current"}
                        danger={r.pastDueSubscriptions > 0}
                      />
                    </div>
                    {isDemo && (
                      <p className="text-[10px] text-[rgba(255,255,255,0.60)] mt-2 text-center">
                        Sample data. Connect Stripe to see real metrics.
                      </p>
                    )}
                  </div>
                );
              })()}
            </div>
          </div>

          {/* ─── Kanban ────────────────────────────────────────────────────── */}
          <DealPipeline deals={deals} onUpdate={usingDemo ? () => {} : fetchDeals} />
        </>
    </div>
  );
}

// ─── Reusable components ──────────────────────────────────────────────────────

function MetricCard({ icon, iconBg, label, value }: {
  icon: React.ReactNode;
  iconBg: string;
  label: string;
  value: string;
}) {
  return (
    <div className="bg-[rgba(255,255,255,0.02)] border border-[rgba(255,255,255,0.06)] rounded-xl p-4 flex items-center gap-4">
      <div className={`p-2.5 rounded-lg border ${iconBg}`}>
        {icon}
      </div>
      <div>
        <p className="text-[11px] text-[rgba(255,255,255,0.85)] uppercase tracking-wider font-heading font-semibold">{label}</p>
        <p className="text-lg font-heading font-bold text-white">{value}</p>
      </div>
    </div>
  );
}

function MetricMini({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-[rgba(255,255,255,0.03)] rounded-lg p-2.5 border border-[rgba(255,255,255,0.04)]">
      <p className="text-[10px] text-[rgba(255,255,255,0.85)] font-heading mb-0.5">{label}</p>
      <p className="text-sm font-heading font-bold text-white">{value}</p>
    </div>
  );
}

function HealthCard({ icon, label, value, sub, danger }: {
  icon: React.ReactNode;
  label: string;
  value: string;
  sub: string;
  danger?: boolean;
}) {
  return (
    <div className="bg-[rgba(255,255,255,0.03)] rounded-lg p-3 border border-[rgba(255,255,255,0.04)]">
      <div className="flex items-center gap-1.5 mb-1.5">
        <span className={danger ? "text-[#EF4444]" : "text-[rgba(255,255,255,0.60)]"}>{icon}</span>
        <p className="text-[10px] text-[rgba(255,255,255,0.85)] font-heading">{label}</p>
      </div>
      <p className={`text-sm font-heading font-bold ${danger ? "text-[#EF4444]" : "text-white"}`}>{value}</p>
      <p className="text-[10px] text-[rgba(255,255,255,0.60)] mt-0.5">{sub}</p>
    </div>
  );
}
