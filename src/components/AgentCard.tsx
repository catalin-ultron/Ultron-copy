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

const statusConfig: Record<string, { icon: typeof Bot; color: string; bg: string }> = {
  active: { icon: CheckCircle2, color: "text-success", bg: "bg-success" },
  paused: { icon: PauseCircle, color: "text-warning", bg: "bg-warning" },
  retired: { icon: Power, color: "text-text-tertiary", bg: "bg-text-tertiary" },
};

export default function AgentCard({ agent }: AgentCardProps) {
  const status = statusConfig[agent.status] || statusConfig.retired;

  const completionRate =
    agent.tasks_assigned > 0
      ? Math.round((agent.tasks_completed / agent.tasks_assigned) * 100)
      : 0;

  return (
    <div className="glass-card rounded-xl p-5 transition-all duration-300">
      <div className="flex items-start justify-between mb-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-lg bg-primary/10 border border-primary/20">
            <Bot className="w-5 h-5 text-primary" />
          </div>
          <div>
            <h3 className="font-heading font-semibold text-text-primary text-sm">
              {agent.name}
            </h3>
            <p className="text-xs text-text-tertiary">
              {typeLabels[agent.agent_type] || agent.agent_type}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <div className={cn("w-2 h-2 rounded-full", status.bg, agent.status === "active" && "animate-pulse-glow")} />
          <span className={cn("text-xs font-medium capitalize", status.color)}>
            {agent.status}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 mb-4">
        <div className="p-2 rounded-lg bg-surface text-center">
          <p className="text-lg font-heading font-bold text-text-primary">
            {agent.tasks_completed}
          </p>
          <p className="text-[10px] text-text-tertiary uppercase">Completed</p>
        </div>
        <div className="p-2 rounded-lg bg-surface text-center">
          <p className="text-lg font-heading font-bold text-text-primary">
            {completionRate}%
          </p>
          <p className="text-[10px] text-text-tertiary uppercase">Success</p>
        </div>
      </div>

      {agent.performance_score != null && (
        <div className="mb-4">
          <div className="flex items-center justify-between text-xs mb-1">
            <span className="text-text-tertiary">Performance</span>
            <span className="text-text-secondary font-mono">{agent.performance_score}/100</span>
          </div>
          <div className="h-1.5 bg-background rounded-full overflow-hidden">
            <div
              className={cn(
                "h-full rounded-full transition-all",
                Number(agent.performance_score) >= 80
                  ? "bg-success"
                  : Number(agent.performance_score) >= 50
                  ? "bg-warning"
                  : "bg-danger"
              )}
              style={{ width: `${agent.performance_score}%` }}
            />
          </div>
        </div>
      )}

      <div className="text-xs text-text-tertiary pt-3 border-t border-border">
        {agent.last_active
          ? `Last active ${formatRelativeTime(agent.last_active)}`
          : "Never active"}
      </div>
    </div>
  );
}
