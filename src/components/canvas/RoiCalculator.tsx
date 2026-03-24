"use client";

import React from "react";
import { motion } from "framer-motion";
import { Calculator, TrendingUp, ArrowRight } from "lucide-react";
import { cn } from "@/lib/utils";
import InsightsSection from "./shared/InsightsSection";
import { brand, surface, hoverCard } from "./shared/tokens";

// ---------------------------------------------------------------------------
// Types – flexible enough to handle various AI-generated shapes
// ---------------------------------------------------------------------------

interface CostCategory {
  category: string;
  value: number | string;
  calculation?: string;
}

interface RoiInputs {
  process_name?: string;
  employees_involved?: number;
  time_per_task_minutes?: number;
  tasks_per_month?: number;
  hourly_wage?: number;
  automation_setup_cost?: number;
  monthly_automation_cost?: number;
  error_rate_current?: number;
  error_cost_average?: number;
  automation_efficiency_gain?: number;
  [key: string]: unknown;
}

interface RoiCalculations {
  current_monthly_cost?: number;
  total_current_cost?: number;
  total_automated_cost?: number;
  monthly_savings?: number;
  annual_savings?: number;
  break_even_months?: number;
  year_1_roi?: number;
  year_2_roi?: number;
  year_3_roi?: number;
  year_3_total_value?: number;
  monthly_labor_hours?: number;
  current_error_cost?: number;
  automated_error_cost?: number;
  automated_labor_cost?: number;
  [key: string]: unknown;
}

interface RoiBreakdown {
  current_state?: CostCategory[];
  automated_state?: CostCategory[];
}

export interface RoiCalculatorProps {
  title?: string;
  description?: string;
  inputs?: RoiInputs;
  calculations?: RoiCalculations;
  breakdown?: RoiBreakdown;
  insights?: string[];
  recommendations?: string[];
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function fmtNum(v: unknown): string {
  if (v === undefined || v === null) return "—";
  const n = Number(v);
  if (isNaN(n)) return String(v);
  if (Math.abs(n) >= 1000) return `$${n.toLocaleString()}`;
  if (n % 1 !== 0) return n.toFixed(1);
  return String(n);
}

function fmtMoney(v: unknown): string {
  if (v === undefined || v === null) return "—";
  const n = Number(v);
  if (isNaN(n)) return String(v);
  return `$${n.toLocaleString()}`;
}

function fmtPct(v: unknown): string {
  if (v === undefined || v === null) return "—";
  const n = Number(v);
  if (isNaN(n)) return String(v);
  return `${n.toLocaleString()}%`;
}

// ---------------------------------------------------------------------------
// Sub-components
// ---------------------------------------------------------------------------

function StatCard({ label, value, sub, accent }: { label: string; value: string; sub?: string; accent?: boolean }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      className={cn(
        "rounded-xl border p-4 flex flex-col gap-1",
        accent
          ? "bg-[#DA4E24]/[0.06] border-[#DA4E24]/[0.15]"
          : `${surface.subtle.bg} ${surface.subtle.border}`,
      )}
    >
      <span className="text-[10px] font-bold uppercase tracking-wider text-white/40">{label}</span>
      <span className={cn("text-lg font-bold tabular-nums", accent ? "text-[#DA4E24]" : "text-white/90")}>{value}</span>
      {sub && <span className="text-[10px] text-white/30">{sub}</span>}
    </motion.div>
  );
}

function CostBreakdown({ title, items, color }: { title: string; items: CostCategory[]; color: "current" | "automated" }) {
  return (
    <div className={cn(
      "rounded-xl border p-4",
      color === "current" ? "bg-white/[0.02] border-white/[0.06]" : "bg-[#DA4E24]/[0.03] border-[#DA4E24]/[0.08]",
    )}>
      <h4 className={cn(
        "text-[10px] font-bold uppercase tracking-wider mb-3",
        color === "current" ? "text-white/40" : "text-[#DA4E24]/70",
      )}>{title}</h4>
      <div className="flex flex-col gap-2">
        {items.map((item, i) => (
          <div key={i} className="flex items-center justify-between gap-2">
            <span className="text-[12px] text-white/60">{item.category}</span>
            <div className="flex items-center gap-2">
              <span className="text-[12px] font-medium text-white/80 tabular-nums">{fmtMoney(item.value)}</span>
            </div>
          </div>
        ))}
      </div>
      {items.length > 0 && (
        <div className="mt-2 pt-2 border-t border-white/[0.06] flex items-center justify-between">
          <span className="text-[11px] font-medium text-white/50">Total</span>
          <span className="text-[13px] font-bold text-white/90 tabular-nums">
            {fmtMoney(items.reduce((sum, i) => sum + Number(i.value || 0), 0))}
          </span>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

export default function RoiCalculator({
  title,
  description,
  inputs,
  calculations,
  breakdown,
  insights,
  recommendations,
}: RoiCalculatorProps) {
  const calc = calculations || {};

  return (
    <div className="w-full">
      {/* Header */}
      <div className="flex items-center gap-2.5 mb-5">
        <div className={cn("w-8 h-8 rounded-lg flex items-center justify-center", brand.iconBox)}>
          <Calculator className="w-4 h-4 text-[#DA4E24]" />
        </div>
        <div>
          <h2 className="text-sm font-semibold text-white/90">{title || "ROI Calculator"}</h2>
          {description && <p className="text-[11px] text-white/40 mt-0.5">{description}</p>}
        </div>
      </div>

      {/* Key metrics row */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5">
        {calc.monthly_savings !== undefined && (
          <StatCard label="Monthly Savings" value={fmtMoney(calc.monthly_savings)} accent />
        )}
        {calc.annual_savings !== undefined && (
          <StatCard label="Annual Savings" value={fmtMoney(calc.annual_savings)} accent />
        )}
        {calc.break_even_months !== undefined && (
          <StatCard label="Break-even" value={`${fmtNum(calc.break_even_months)} mo`} />
        )}
        {calc.year_3_total_value !== undefined && (
          <StatCard label="3-Year Value" value={fmtMoney(calc.year_3_total_value)} />
        )}
        {calc.year_1_roi !== undefined && (
          <StatCard label="Year 1 ROI" value={fmtPct(calc.year_1_roi)} />
        )}
        {calc.year_3_roi !== undefined && (
          <StatCard label="Year 3 ROI" value={fmtPct(calc.year_3_roi)} />
        )}
      </div>

      {/* Cost comparison */}
      {breakdown && (breakdown.current_state || breakdown.automated_state) && (
        <div className="mb-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {breakdown.current_state && breakdown.current_state.length > 0 && (
              <CostBreakdown title="Current State (Monthly)" items={breakdown.current_state} color="current" />
            )}
            {breakdown.automated_state && breakdown.automated_state.length > 0 && (
              <CostBreakdown title="Automated State (Monthly)" items={breakdown.automated_state} color="automated" />
            )}
          </div>
          {calc.total_current_cost !== undefined && calc.total_automated_cost !== undefined && (
            <div className="mt-3 flex items-center justify-center gap-3 text-[12px]">
              <span className="text-white/50 tabular-nums">{fmtMoney(calc.total_current_cost)}/mo</span>
              <ArrowRight className="w-3.5 h-3.5 text-[#DA4E24]" />
              <span className="text-[#DA4E24] font-medium tabular-nums">{fmtMoney(calc.total_automated_cost)}/mo</span>
              <span className="text-white/30">|</span>
              <span className="text-emerald-400 font-medium flex items-center gap-1">
                <TrendingUp className="w-3 h-3" />
                {fmtMoney(calc.monthly_savings)} saved
              </span>
            </div>
          )}
        </div>
      )}

      {/* Inputs summary (collapsed) */}
      {inputs && inputs.process_name && (
        <div className={cn("rounded-xl border p-4 mb-5", surface.subtle.bg, surface.subtle.border)}>
          <h4 className="text-[10px] font-bold uppercase tracking-wider text-white/40 mb-2">Assumptions</h4>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-1.5">
            {inputs.process_name && (
              <div className="text-[11px]"><span className="text-white/40">Process:</span> <span className="text-white/70">{inputs.process_name}</span></div>
            )}
            {inputs.employees_involved !== undefined && (
              <div className="text-[11px]"><span className="text-white/40">Employees:</span> <span className="text-white/70">{inputs.employees_involved}</span></div>
            )}
            {inputs.tasks_per_month !== undefined && (
              <div className="text-[11px]"><span className="text-white/40">Tasks/mo:</span> <span className="text-white/70">{inputs.tasks_per_month}</span></div>
            )}
            {inputs.hourly_wage !== undefined && (
              <div className="text-[11px]"><span className="text-white/40">Hourly wage:</span> <span className="text-white/70">${inputs.hourly_wage}</span></div>
            )}
            {inputs.automation_setup_cost !== undefined && (
              <div className="text-[11px]"><span className="text-white/40">Setup cost:</span> <span className="text-white/70">{fmtMoney(inputs.automation_setup_cost)}</span></div>
            )}
            {inputs.monthly_automation_cost !== undefined && (
              <div className="text-[11px]"><span className="text-white/40">Platform/mo:</span> <span className="text-white/70">{fmtMoney(inputs.monthly_automation_cost)}</span></div>
            )}
          </div>
        </div>
      )}

      <InsightsSection insights={insights || []} recommendations={recommendations} />
    </div>
  );
}
