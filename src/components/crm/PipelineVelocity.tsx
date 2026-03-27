"use client";

import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/lib/supabase";
import type { Deal } from "@/lib/supabase";
import { stageOrder, formatCurrency } from "@/lib/utils";
import { Loader2, TrendingUp, Clock, DollarSign, Zap } from "lucide-react";

type PipelineVelocityProps = {
  userId: string;
};

const stageLabels: Record<string, string> = {
  discovery: "Discovery",
  proposal: "Proposal",
  negotiation: "Negotiation",
  verbal: "Verbal",
  contract: "Contract",
  won: "Won",
  lost: "Lost",
};

const stageColors: Record<string, string> = {
  discovery: "#3B82F6",
  proposal: "#6366F1",
  negotiation: "#F59E0B",
  verbal: "#A855F7",
  contract: "#06B6D4",
  won: "#10B981",
  lost: "#EF4444",
};

type StageMetrics = {
  stage: string;
  count: number;
  avgDays: number;
  conversionRate: number;
};

export default function PipelineVelocity({ userId }: PipelineVelocityProps) {
  const [deals, setDeals] = useState<Deal[]>([]);
  const [loading, setLoading] = useState(true);
  const [stageMetrics, setStageMetrics] = useState<StageMetrics[]>([]);
  const [winRate, setWinRate] = useState(0);
  const [avgCycle, setAvgCycle] = useState(0);
  const [avgValue, setAvgValue] = useState(0);
  const [pipelineVelocity, setPipelineVelocity] = useState(0);

  const computeMetrics = useCallback((dealList: Deal[]) => {
    if (dealList.length === 0) return;

    // Count deals per stage
    const stageCounts: Record<string, number> = {};
    for (const stage of stageOrder) {
      stageCounts[stage] = dealList.filter((d) => d.stage === stage).length;
    }

    // Compute avg days in each stage using metadata stage_history if available,
    // otherwise approximate from created_at to now or updated_at
    const metrics: StageMetrics[] = stageOrder.map((stage, idx) => {
      const stageDeals = dealList.filter((d) => d.stage === stage);
      let avgDays = 0;

      if (stageDeals.length > 0) {
        const totalDays = stageDeals.reduce((sum, d) => {
          const created = new Date(d.created_at).getTime();
          const updated = new Date(d.updated_at).getTime();
          const days = Math.max(1, Math.round((updated - created) / (1000 * 60 * 60 * 24)));
          return sum + days;
        }, 0);
        avgDays = Math.round(totalDays / stageDeals.length);
      }

      // Conversion rate: deals that moved past this stage / deals that entered this stage
      let conversionRate = 0;
      if (idx < stageOrder.length - 2) {
        // Exclude won/lost from sequential conversion
        const enteredThisStage = dealList.filter((d) => {
          const stageIdx = stageOrder.indexOf(d.stage);
          return stageIdx >= idx;
        }).length;
        const movedPast = dealList.filter((d) => {
          const stageIdx = stageOrder.indexOf(d.stage);
          return stageIdx > idx;
        }).length;
        conversionRate = enteredThisStage > 0 ? Math.round((movedPast / enteredThisStage) * 100) : 0;
      }

      return {
        stage,
        count: stageCounts[stage] || 0,
        avgDays,
        conversionRate,
      };
    });

    setStageMetrics(metrics);

    // Win rate
    const wonCount = dealList.filter((d) => d.stage === "won").length;
    const lostCount = dealList.filter((d) => d.stage === "lost").length;
    const closedTotal = wonCount + lostCount;
    setWinRate(closedTotal > 0 ? Math.round((wonCount / closedTotal) * 100) : 0);

    // Average deal cycle (won deals only)
    const wonDeals = dealList.filter((d) => d.stage === "won");
    if (wonDeals.length > 0) {
      const totalCycleDays = wonDeals.reduce((sum, d) => {
        const created = new Date(d.created_at).getTime();
        const updated = new Date(d.updated_at).getTime();
        return sum + Math.max(1, Math.round((updated - created) / (1000 * 60 * 60 * 24)));
      }, 0);
      setAvgCycle(Math.round(totalCycleDays / wonDeals.length));
    }

    // Average deal value
    const dealsWithValue = dealList.filter((d) => d.value && d.value > 0);
    if (dealsWithValue.length > 0) {
      const totalValue = dealsWithValue.reduce((sum, d) => sum + (d.value || 0), 0);
      setAvgValue(Math.round(totalValue / dealsWithValue.length));
    }

    // Pipeline velocity = (# deals * avg value * win rate%) / avg cycle
    const activeDeals = dealList.filter((d) => !["won", "lost"].includes(d.stage));
    const wr = closedTotal > 0 ? wonCount / closedTotal : 0;
    const av = dealsWithValue.length > 0
      ? dealsWithValue.reduce((s, d) => s + (d.value || 0), 0) / dealsWithValue.length
      : 0;
    const ac = avgCycle || 30;
    setPipelineVelocity(Math.round((activeDeals.length * av * wr) / ac));
  }, [avgCycle]);

  useEffect(() => {
    async function fetchDeals() {
      setLoading(true);
      const { data } = await supabase
        .from("deals")
        .select("*")
        .eq("user_id", userId);

      if (data) {
        setDeals(data as Deal[]);
        computeMetrics(data as Deal[]);
      }
      setLoading(false);
    }
    fetchDeals();
  }, [userId, computeMetrics]);

  const maxCount = Math.max(...stageMetrics.map((s) => s.count), 1);

  if (loading) {
    return (
      <div className="rounded-lg border border-[rgba(255,255,255,0.08)] bg-[#0A0A0A] p-5 flex items-center justify-center py-16">
        <Loader2 size={20} className="animate-spin text-[rgba(255,255,255,0.60)]" />
      </div>
    );
  }

  if (deals.length === 0) {
    return (
      <div className="rounded-lg border border-[rgba(255,255,255,0.08)] bg-[#0A0A0A] p-5">
        <h3 className="text-[11px] text-[rgba(255,255,255,0.85)] uppercase tracking-wider font-heading font-semibold mb-4">
          Pipeline Velocity
        </h3>
        <p className="text-center text-sm font-body text-[rgba(255,255,255,0.60)] py-10">
          No deals to analyze
        </p>
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-[rgba(255,255,255,0.08)] bg-[#0A0A0A] p-5">
      <h3 className="text-[11px] text-[rgba(255,255,255,0.85)] uppercase tracking-wider font-heading font-semibold mb-6">
        Pipeline Velocity
      </h3>

      {/* Funnel visualization */}
      <div className="flex items-end gap-1.5 mb-2">
        {stageMetrics.map((sm) => {
          const widthPercent = Math.max(10, (sm.count / maxCount) * 100);
          const color = stageColors[sm.stage] || "#6B7280";

          return (
            <div
              key={sm.stage}
              className="flex-1 flex flex-col items-center"
            >
              <div
                className="w-full rounded-t-md transition-all relative group"
                style={{
                  height: `${Math.max(24, widthPercent * 1.2)}px`,
                  backgroundColor: `${color}30`,
                  borderBottom: `3px solid ${color}`,
                }}
              >
                <div
                  className="absolute inset-0 rounded-t-md opacity-0 group-hover:opacity-100 transition-opacity"
                  style={{ backgroundColor: `${color}20` }}
                />
              </div>
            </div>
          );
        })}
      </div>

      {/* Stage labels and metrics below bars */}
      <div className="flex gap-1.5 mb-6">
        {stageMetrics.map((sm) => {
          const color = stageColors[sm.stage] || "#6B7280";

          return (
            <div key={sm.stage} className="flex-1 text-center">
              <p
                className="text-[10px] font-heading font-semibold uppercase tracking-wider mb-1"
                style={{ color }}
              >
                {stageLabels[sm.stage]}
              </p>
              <p className="text-xs font-body text-[rgba(255,255,255,0.85)]">
                {sm.count} deals
              </p>
              <p className="text-[10px] font-body text-[rgba(255,255,255,0.60)]">
                {sm.avgDays}d avg
              </p>
              {sm.conversionRate > 0 && (
                <p className="text-[10px] font-body text-[rgba(255,255,255,0.60)]">
                  {sm.conversionRate}% conv
                </p>
              )}
            </div>
          );
        })}
      </div>

      {/* Metric cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <MetricCard
          icon={TrendingUp}
          label="Win Rate"
          value={`${winRate}%`}
          color="#10B981"
        />
        <MetricCard
          icon={Clock}
          label="Avg Cycle"
          value={`${avgCycle}d`}
          color="#F59E0B"
        />
        <MetricCard
          icon={DollarSign}
          label="Avg Value"
          value={formatCurrency(avgValue)}
          color="#3B82F6"
        />
        <MetricCard
          icon={Zap}
          label="Velocity"
          value={formatCurrency(pipelineVelocity)}
          subLabel="/day"
          color="#DA4E24"
        />
      </div>
    </div>
  );
}

function MetricCard({
  icon: Icon,
  label,
  value,
  subLabel,
  color,
}: {
  icon: typeof TrendingUp;
  label: string;
  value: string;
  subLabel?: string;
  color: string;
}) {
  return (
    <div className="rounded-md border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.02)] p-3">
      <div className="flex items-center gap-2 mb-2">
        <div
          className="flex h-6 w-6 items-center justify-center rounded"
          style={{ backgroundColor: `${color}20` }}
        >
          <Icon size={14} style={{ color }} />
        </div>
        <span className="text-[10px] text-[rgba(255,255,255,0.60)] uppercase tracking-wider font-heading font-semibold">
          {label}
        </span>
      </div>
      <p className="text-lg font-heading font-semibold text-[rgba(255,255,255,0.85)]">
        {value}
        {subLabel && (
          <span className="text-xs font-body text-[rgba(255,255,255,0.60)] ml-0.5">{subLabel}</span>
        )}
      </p>
    </div>
  );
}
