"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { cn } from "@/lib/utils";
import {
  MessageSquare,
  CheckCircle2,
  Clock,
  Star,
  TrendingUp,
  TrendingDown,
} from "lucide-react";

/* Demo stat cards matching the Figma design */
const STATS = [
  {
    label: "Total Conversations",
    value: "12,847",
    trend: "+12.5%",
    trendUp: true,
    icon: MessageSquare,
  },
  {
    label: "AI Resolution Rate",
    value: "78.2%",
    trend: "+3.1%",
    trendUp: true,
    icon: CheckCircle2,
  },
  {
    label: "Avg Response Time",
    value: "1.4s",
    trend: "-0.3s",
    trendUp: false,
    icon: Clock,
  },
  {
    label: "Customer Satisfaction",
    value: "4.7/5",
    trend: "+0.2",
    trendUp: true,
    icon: Star,
  },
];

/* Demo agent performance data */
const AGENTS = [
  { name: "ProspectIQ Engine", conversations: "4,521", responseTime: "1.2s", satisfaction: 92 },
  { name: "Ghost Writer", conversations: "3,847", responseTime: "1.8s", satisfaction: 88 },
  { name: "Deal Closer", conversations: "2,156", responseTime: "2.1s", satisfaction: 85 },
  { name: "Content Engine", conversations: "1,923", responseTime: "1.5s", satisfaction: 90 },
  { name: "Clone Army", conversations: "400", responseTime: "3.2s", satisfaction: 78 },
];

export default function DashboardPage() {
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function init() {
      const { data: { session } } = await supabase.auth.getSession();
      if (session) setLoading(false);
      else setLoading(false);
    }
    init();
  }, []);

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
      {/* Analytics & Insights container */}
      <div className="border border-[rgba(255,255,255,0.08)] rounded-2xl p-6">
        <h2 className="text-lg font-heading font-semibold text-white mb-5">Analytics & Insights</h2>

        {/* Stat cards grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
          {STATS.map((stat) => {
            const Icon = stat.icon;
            return (
              <div
                key={stat.label}
                className="border border-[rgba(255,255,255,0.08)] rounded-xl p-4"
              >
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs text-[rgba(255,255,255,0.4)]">{stat.label}</span>
                  <Icon className="w-4 h-4 text-[rgba(255,255,255,0.2)]" />
                </div>
                <div className="flex items-end justify-between">
                  <span className="text-2xl font-heading font-bold text-white">{stat.value}</span>
                  <span className={cn(
                    "flex items-center gap-1 text-xs font-medium",
                    stat.trendUp ? "text-[#34C759]" : "text-[#DA4E24]"
                  )}>
                    {stat.trendUp ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                    {stat.trend}
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Agent Performance Leaderboard */}
        <h3 className="text-sm font-heading font-semibold text-white mb-4">Agent Performance Leaderboard</h3>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-[rgba(255,255,255,0.06)]">
                <th className="text-left pb-3 text-xs font-medium text-[rgba(255,255,255,0.35)] uppercase tracking-wider">
                  Agent Name
                </th>
                <th className="text-left pb-3 text-xs font-medium text-[rgba(255,255,255,0.35)] uppercase tracking-wider">
                  Conversations
                </th>
                <th className="text-left pb-3 text-xs font-medium text-[rgba(255,255,255,0.35)] uppercase tracking-wider">
                  Avg. Response Time
                </th>
                <th className="text-left pb-3 text-xs font-medium text-[rgba(255,255,255,0.35)] uppercase tracking-wider">
                  Satisfaction %
                </th>
              </tr>
            </thead>
            <tbody>
              {AGENTS.map((agent) => (
                <tr key={agent.name} className="border-b border-[rgba(255,255,255,0.04)] last:border-b-0">
                  <td className="py-3.5">
                    <div className="flex items-center gap-2.5">
                      <div className="w-2 h-2 rounded-full bg-[#DA4E24]" />
                      <span className="text-sm text-white">{agent.name}</span>
                    </div>
                  </td>
                  <td className="py-3.5 text-sm text-[rgba(255,255,255,0.6)]">
                    {agent.conversations}
                  </td>
                  <td className="py-3.5 text-sm text-[rgba(255,255,255,0.6)]">
                    {agent.responseTime}
                  </td>
                  <td className="py-3.5">
                    <div className="flex items-center gap-3">
                      <div className="flex-1 h-1.5 rounded-full bg-[rgba(255,255,255,0.06)] overflow-hidden max-w-[120px]">
                        <div
                          className="h-full rounded-full bg-[#DA4E24]"
                          style={{ width: `${agent.satisfaction}%` }}
                        />
                      </div>
                      <span className="text-sm text-[rgba(255,255,255,0.6)] tabular-nums w-10 text-right">
                        {agent.satisfaction}%
                      </span>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
