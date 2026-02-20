"use client";

import { Agent } from "@/lib/supabase";
import { cn, formatRelativeTime } from "@/lib/utils";
import { Bot, CheckCircle2, PauseCircle, Power } from "lucide-react";

type AgentCardProps = {
  agent: Agent;
};

const typeLabels: Record<string, string> = {
  sdr: "SDR",
  "content-manager": "Content Manager",
  "account-manager": "Account Manager",
  research: "Research Analyst",
  finance: "Finance Analyst",
  recruiter: "Recruiter",
  custom: "Custom Agent",
};

const statusConfig: Record<string, { icon: typeof Bot; color: string; dotColor: string }> = {
  active: { icon: CheckCircle2, color: "text-white", dotColor: "bg-white" },
  paused: { icon: PauseCircle, color: "text-[rgba(255,255,255,0.5)]", dotColor: "bg-[rgba(255,255,255,0.5)]" },
  retired: { icon: Power, color: "text-[rgba(255,255,255,0.3)]", dotColor: "bg-[rgba(255,255,255,0.3)]" },
};

export default function AgentCard({ agent }: AgentCardProps) {
  const status = statusConfig[agent.status] || statusConfig.retired;

  const completionRate =
    agent.tasks_assigned > 0
      ? Math.round((agent.tasks_completed / agent.tasks_assigned) * 100)
      : 0;

  return (
    <div className="border border-[rgba(255,255,255,0.08)] rounded-xl p-5 transition-colors hover:border-[rgba(255,255,255,0.12)]">
      <div className="flex items-start justify-between mb-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[rgba(218,78,36,0.1)] border border-[rgba(218,78,36,0.2)] flex items-center justify-center">
            <Bot className="w-5 h-5 text-[#DA4E24]" />
          </div>
          <div>
            <h3 className="font-heading font-semibold text-white text-sm">
              {agent.name}
            </h3>
            <p className="text-xs text-[rgba(255,255,255,0.35)]">
              {typeLabels[agent.agent_type] || agent.agent_type}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <div className={cn("w-2 h-2 rounded-full", status.dotColor, agent.status === "active" && "animate-pulse-glow")} />
          <span className={cn("text-xs font-medium capitalize", status.color)}>
            {agent.status}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 mb-4">
        <div className="p-2.5 rounded-lg bg-[rgba(255,255,255,0.03)] border border-[rgba(255,255,255,0.04)] text-center">
          <p className="text-lg font-heading font-bold text-white">
            {agent.tasks_completed}
          </p>
          <p className="text-[10px] text-[rgba(255,255,255,0.3)] uppercase">Completed</p>
        </div>
        <div className="p-2.5 rounded-lg bg-[rgba(255,255,255,0.03)] border border-[rgba(255,255,255,0.04)] text-center">
          <p className="text-lg font-heading font-bold text-white">
            {completionRate}%
          </p>
          <p className="text-[10px] text-[rgba(255,255,255,0.3)] uppercase">Success</p>
        </div>
      </div>

      {agent.performance_score != null && (
        <div className="mb-4">
          <div className="flex items-center justify-between text-xs mb-1.5">
            <span className="text-[rgba(255,255,255,0.35)]">Performance</span>
            <span className="text-[rgba(255,255,255,0.5)] font-mono">{agent.performance_score}/100</span>
          </div>
          <div className="h-1.5 bg-[rgba(255,255,255,0.06)] rounded-full overflow-hidden">
            <div
              className={cn(
                "h-full rounded-full transition-all",
                Number(agent.performance_score) >= 80
                  ? "bg-white"
                  : Number(agent.performance_score) >= 50
                  ? "bg-[rgba(255,255,255,0.5)]"
                  : "bg-[rgba(255,255,255,0.3)]"
              )}
              style={{ width: `${agent.performance_score}%` }}
            />
          </div>
        </div>
      )}

      <div className="text-xs text-[rgba(255,255,255,0.3)] pt-3 border-t border-[rgba(255,255,255,0.06)]">
        {agent.last_active
          ? `Last active ${formatRelativeTime(agent.last_active)}`
          : "Never active"}
      </div>
    </div>
  );
}
