"use client";

import type { Agent } from "@/lib/supabase";
import { getAgentIcon } from "./AgentManager";
import { formatRelativeTime } from "@/lib/utils";
import { MAINTENANCE_MODE } from "@/lib/constants";

interface AgentStatusGridProps {
  agents: Agent[];
}

export function AgentStatusGrid({ agents }: AgentStatusGridProps) {
  return (
    <div className="border border-[rgba(255,255,255,0.08)] rounded-xl bg-[#0A0A0A] p-4">
      <h3 className="font-heading text-xs text-[#DA4E24] tracking-widest uppercase mb-4">Agent Status</h3>
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
        {agents.map((agent) => {
          const config = agent.config as Record<string, string> | null;
          const iconName = config?.icon || config?.emoji || "Shield";
          const color = config?.color || "#DA4E24";
          const IconComponent = getAgentIcon(iconName);
          const isActive = agent.status === "active";
          const isIdle = agent.status === "idle";

          return (
            <div
              key={agent.id}
              className="border border-[rgba(255,255,255,0.06)] rounded-xl p-3 bg-[rgba(255,255,255,0.02)] hover:bg-[rgba(255,255,255,0.04)] transition-colors"
            >
              <div className="flex items-center gap-2.5 mb-3">
                <div
                  className="w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0"
                  style={{ backgroundColor: `${color}15`, border: `1px solid ${color}30` }}
                >
                  <IconComponent className="w-4.5 h-4.5" style={{ color }} />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-medium text-white truncate">{agent.name}</div>
                  <div className="text-[10px] text-[rgba(255,255,255,0.3)] truncate">{agent.agent_type}</div>
                </div>
              </div>

              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <div className={`w-1.5 h-1.5 rounded-full ${
                    isActive ? "bg-[#34C759] animate-pulse" :
                    isIdle ? "bg-[#FFD60A]" :
                    "bg-[rgba(255,255,255,0.2)]"
                  }`} />
                  <span className="text-[10px] font-heading text-[rgba(255,255,255,0.4)] uppercase">
                    {agent.status}
                  </span>
                  {MAINTENANCE_MODE && (
                    <span className="text-[9px] font-medium px-1 py-0.5 rounded bg-amber-400/20 text-amber-400 leading-none">
                      maintenance
                    </span>
                  )}
                </div>
                <span className="text-[9px] text-[rgba(255,255,255,0.2)]">
                  {agent.tasks_completed} done
                </span>
              </div>

              {agent.last_active && (
                <div className="mt-2 pt-2 border-t border-[rgba(255,255,255,0.04)]">
                  <span className="text-[9px] text-[rgba(255,255,255,0.2)]">
                    Last: {formatRelativeTime(agent.last_active)}
                  </span>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
