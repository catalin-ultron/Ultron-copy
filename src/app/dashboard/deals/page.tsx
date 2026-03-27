"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { Deal } from "@/lib/supabase";
import DealPipeline from "@/components/DealPipeline";
import PipelineVelocity from "@/components/crm/PipelineVelocity";
import { DEMO_DEALS, isDemoDismissed, dismissDemo } from "@/lib/demo-data";
import { formatCurrency } from "@/lib/utils";
import {
  Handshake,
  ArrowRight,
  MessageSquare,
  DollarSign,
  TrendingUp,
  Target,
  Repeat,
  Receipt,
  AlertCircle,
  BarChart3,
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
    } catch { /* Stripe not configured — skip */ }
  }, []);

  useEffect(() => {
    fetchDeals();
    fetchRevenue();
  }, [fetchDeals, fetchRevenue]);

  const totalPipeline = deals
    .filter((d) => !["won", "lost"].includes(d.stage))
    .reduce((sum, d) => sum + (Number(d.value) || 0), 0);

  const weightedPipeline = deals
    .filter((d) => !["won", "lost"].includes(d.stage))
    .reduce((sum, d) => sum + (Number(d.value) || 0) * (d.probability / 100), 0);

  const wonDeals = deals.filter((d) => d.stage === "won");
  const wonValue = wonDeals.reduce((sum, d) => sum + (Number(d.value) || 0), 0);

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
      <div>
        <h1 className="text-2xl font-heading font-bold text-white">Deal Pipeline</h1>
        <p className="text-text-secondary text-sm mt-1">
          Track and manage your sales pipeline with Deal Closer
        </p>
      </div>

      {/* Demo banner */}
      {usingDemo && (
        <div className="flex items-center justify-between rounded-xl border border-[#DA4E24]/30 bg-[#DA4E24]/5 px-4 py-3">
          <p className="text-sm text-[rgba(255,255,255,0.80)]">
            <span className="font-heading font-semibold text-[#DA4E24]">Demo data</span> — sample deals to help you explore. They disappear when you add your own.
          </p>
          <button
            onClick={() => {
              dismissDemo("deals");
              setDeals([]);
              setUsingDemo(false);
            }}
            className="shrink-0 ml-4 text-xs text-[rgba(255,255,255,0.60)] hover:text-white border border-[rgba(255,255,255,0.08)] rounded-lg px-3 py-1.5 hover:bg-[rgba(255,255,255,0.05)] transition-colors"
          >
            Dismiss
          </button>
        </div>
      )}

      {deals.length === 0 ? (
        <div className="card p-12 text-center">
          <Handshake className="w-12 h-12 text-text-tertiary mx-auto mb-4" />
          <h2 className="text-lg font-heading font-semibold text-white mb-2">
            No deals yet
          </h2>
          <p className="text-text-secondary text-sm max-w-md mx-auto mb-6">
            Tell Ultron about your prospects. Deals will appear in your pipeline automatically.
          </p>
          <Link
            href="/dashboard/chat?department=sales"
            className="btn-primary inline-flex items-center gap-2 text-sm"
          >
            <MessageSquare className="w-4 h-4" />
            Start closing deals
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      ) : (
        <>
          {/* Pipeline summary */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-[rgba(255,255,255,0.02)] border border-[rgba(255,255,255,0.06)] rounded-xl p-4 flex items-center gap-4">
              <div className="p-2.5 rounded-lg bg-[rgba(218,78,36,0.1)] border border-[rgba(218,78,36,0.2)]">
                <DollarSign className="w-5 h-5 text-[#DA4E24]" />
              </div>
              <div>
                <p className="text-xs text-[rgba(255,255,255,0.45)] uppercase">Total Pipeline</p>
                <p className="text-lg font-heading font-bold text-white">
                  {formatCurrency(totalPipeline)}
                </p>
              </div>
            </div>
            <div className="bg-[rgba(255,255,255,0.02)] border border-[rgba(255,255,255,0.06)] rounded-xl p-4 flex items-center gap-4">
              <div className="p-2.5 rounded-lg bg-[rgba(255,255,255,0.06)] border border-[rgba(255,255,255,0.08)]">
                <TrendingUp className="w-5 h-5 text-[rgba(255,255,255,0.7)]" />
              </div>
              <div>
                <p className="text-xs text-[rgba(255,255,255,0.45)] uppercase">Weighted Pipeline</p>
                <p className="text-lg font-heading font-bold text-white">
                  {formatCurrency(weightedPipeline)}
                </p>
              </div>
            </div>
            <div className="bg-[rgba(255,255,255,0.02)] border border-[rgba(255,255,255,0.06)] rounded-xl p-4 flex items-center gap-4">
              <div className="p-2.5 rounded-lg bg-[rgba(34,197,94,0.1)] border border-[rgba(34,197,94,0.2)]">
                <Target className="w-5 h-5 text-[#22C55E]" />
              </div>
              <div>
                <p className="text-xs text-[rgba(255,255,255,0.45)] uppercase">Won</p>
                <p className="text-lg font-heading font-bold text-white">
                  {formatCurrency(wonValue)} ({wonDeals.length})
                </p>
              </div>
            </div>
          </div>

          {/* Revenue metrics (Stripe) */}
          {revenue && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div className="bg-[rgba(255,255,255,0.02)] border border-[rgba(255,255,255,0.06)] rounded-xl p-4 flex items-center gap-4">
                <div className="p-2.5 rounded-lg bg-[rgba(99,102,241,0.1)] border border-[rgba(99,102,241,0.2)]">
                  <Repeat className="w-5 h-5 text-[#6366F1]" />
                </div>
                <div>
                  <p className="text-xs text-[rgba(255,255,255,0.45)] uppercase">MRR</p>
                  <p className="text-lg font-heading font-bold text-white">
                    {formatCurrency(revenue.mrr)}
                  </p>
                </div>
              </div>
              <div className="bg-[rgba(255,255,255,0.02)] border border-[rgba(255,255,255,0.06)] rounded-xl p-4 flex items-center gap-4">
                <div className="p-2.5 rounded-lg bg-[rgba(16,185,129,0.1)] border border-[rgba(16,185,129,0.2)]">
                  <BarChart3 className="w-5 h-5 text-[#10B981]" />
                </div>
                <div>
                  <p className="text-xs text-[rgba(255,255,255,0.45)] uppercase">Collected (30d)</p>
                  <p className="text-lg font-heading font-bold text-white">
                    {formatCurrency(revenue.totalCollected)}
                  </p>
                </div>
              </div>
              <div className="bg-[rgba(255,255,255,0.02)] border border-[rgba(255,255,255,0.06)] rounded-xl p-4 flex items-center gap-4">
                <div className="p-2.5 rounded-lg bg-[rgba(245,158,11,0.1)] border border-[rgba(245,158,11,0.2)]">
                  <Receipt className="w-5 h-5 text-[#F59E0B]" />
                </div>
                <div>
                  <p className="text-xs text-[rgba(255,255,255,0.45)] uppercase">Outstanding</p>
                  <p className="text-lg font-heading font-bold text-white">
                    {formatCurrency(revenue.outstanding)}
                  </p>
                </div>
              </div>
              <div className="bg-[rgba(255,255,255,0.02)] border border-[rgba(255,255,255,0.06)] rounded-xl p-4 flex items-center gap-4">
                <div className="p-2.5 rounded-lg bg-[rgba(255,255,255,0.06)] border border-[rgba(255,255,255,0.08)]">
                  {revenue.pastDueSubscriptions > 0 ? (
                    <AlertCircle className="w-5 h-5 text-[#EF4444]" />
                  ) : (
                    <TrendingUp className="w-5 h-5 text-[rgba(255,255,255,0.7)]" />
                  )}
                </div>
                <div>
                  <p className="text-xs text-[rgba(255,255,255,0.45)] uppercase">Subscriptions</p>
                  <p className="text-lg font-heading font-bold text-white">
                    {revenue.activeSubscriptions}
                    {revenue.pastDueSubscriptions > 0 && (
                      <span className="text-sm text-[#EF4444] ml-1">({revenue.pastDueSubscriptions} past due)</span>
                    )}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Pipeline Velocity */}
          {userId && !usingDemo && <PipelineVelocity userId={userId} />}

          {/* Kanban */}
          <DealPipeline deals={deals} onUpdate={usingDemo ? () => {} : fetchDeals} />
        </>
      )}
    </div>
  );
}
