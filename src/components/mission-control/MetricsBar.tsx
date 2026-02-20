"use client";

import { Mail, Send, Package, DollarSign, ListTodo } from "lucide-react";
import type { McMetric, McTask } from "@/lib/supabase";
import type { LucideIcon } from "lucide-react";

const METRIC_CONFIG: Record<string, { label: string; icon: LucideIcon; format?: (v: number) => string }> = {
  emails_sent: { label: "Emails Sent", icon: Mail },
  tweets_posted: { label: "Posts", icon: Send },
  products_shipped: { label: "Shipped", icon: Package },
  revenue: { label: "Revenue", icon: DollarSign, format: (v) => `$${v.toLocaleString()}` },
  active_tasks: { label: "Active Tasks", icon: ListTodo },
};

export function MetricsBar({ metrics, tasks }: { metrics: McMetric[]; tasks: McTask[] }) {
  const metricMap = new Map(metrics.map((m) => [m.key, m]));

  const activeTasks = tasks.filter(
    (t) => t.status === "in_progress" || t.status === "review"
  ).length;

  const displayMetrics = Object.entries(METRIC_CONFIG).map(([key, config]) => {
    const metric = metricMap.get(key);
    const value = key === "active_tasks" ? activeTasks : (metric?.value ?? 0);
    return { key, ...config, value };
  });

  return (
    <div className="border-t border-[rgba(255,255,255,0.06)] px-4 py-2.5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-6">
          {displayMetrics.map((m) => {
            const Icon = m.icon;
            return (
              <div key={m.key} className="flex items-center gap-2">
                <Icon className="w-3.5 h-3.5 text-[rgba(255,255,255,0.2)]" />
                <div className="flex items-baseline gap-1.5">
                  <span className="font-heading text-sm text-white tabular-nums">
                    {m.format ? m.format(m.value) : m.value.toLocaleString()}
                  </span>
                  <span className="font-heading text-[9px] text-[rgba(255,255,255,0.15)] uppercase tracking-wider">
                    {m.label}
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        <div className="font-heading text-[9px] text-[rgba(255,255,255,0.1)]">
          MISSION CONTROL v1.0
        </div>
      </div>
    </div>
  );
}
