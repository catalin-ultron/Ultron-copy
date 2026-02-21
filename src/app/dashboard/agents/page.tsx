"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import type { Agent, McActionLog } from "@/lib/supabase";
import { AgentManager, getAgentIcon } from "@/components/mission-control/AgentManager";
import { formatRelativeTime } from "@/lib/utils";
import { getMissingIntegrations, GOOGLE_WORKSPACE_AGENTS } from "@/lib/agent-integrations";
import { Users, Activity, CheckCircle, Clock, Zap, Link2, Settings2 } from "lucide-react";

export default function AgentsPage() {
  const [agents, setAgents] = useState<Agent[]>([]);
  const [recentActions, setRecentActions] = useState<McActionLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeProviders, setActiveProviders] = useState<string[]>([]);
  const [googleConnected, setGoogleConnected] = useState(false);
  const [showEditor, setShowEditor] = useState(false);

  useEffect(() => {
    async function load() {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return;

      const [agentsRes, actionsRes, integrationsRes] = await Promise.all([
        supabase.from("agents").select("*").eq("user_id", session.user.id).order("created_at", { ascending: true }),
        supabase.from("mc_action_logs").select("*").eq("user_id", session.user.id).order("created_at", { ascending: false }).limit(20),
        supabase.from("integrations").select("provider, status").eq("user_id", session.user.id).eq("status", "active"),
      ]);

      setAgents(agentsRes.data || []);
      setRecentActions(actionsRes.data || []);

      const providers = (integrationsRes.data || []).map((i: { provider: string }) => i.provider);
      setActiveProviders(providers);
      setGoogleConnected(providers.some((p: string) => p.startsWith("google_") || p === "gmail"));

      setLoading(false);
    }
    load();
  }, []);

  if (loading) {
    return (
      <div className="p-6 lg:p-8">
        <div className="animate-pulse space-y-6">
          <div className="h-8 bg-[rgba(255,255,255,0.04)] rounded w-48" />
          <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
            {[...Array(5)].map((_, i) => <div key={i} className="h-32 bg-[rgba(255,255,255,0.04)] rounded-xl" />)}
          </div>
        </div>
      </div>
    );
  }

  const totalTasks = agents.reduce((sum, a) => sum + a.tasks_completed, 0);
  const activeCount = agents.filter((a) => a.status === "active").length;
  const isDeployed = agents.length > 0;

  // Collect all missing integrations across the squad for a single consolidated hint
  const allMissing = new Map<string, string>();
  for (const agent of agents) {
    const archetype = (agent.config as Record<string, string>)?.archetype || "";
    for (const need of getMissingIntegrations(archetype, activeProviders)) {
      if (!allMissing.has(need.provider)) {
        allMissing.set(need.provider, need.label);
      }
    }
  }
  const hasGoogleNeeded = agents.some((a) => {
    const arch = (a.config as Record<string, string>)?.archetype || "";
    return GOOGLE_WORKSPACE_AGENTS[arch] && !googleConnected;
  });

  return (
    <div className="p-6 lg:p-8 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-heading font-bold text-white">Agents</h1>
          <p className="text-[rgba(255,255,255,0.4)] text-sm mt-1">Your autonomous agent squad</p>
        </div>
        {isDeployed && (
          <button
            onClick={() => setShowEditor(!showEditor)}
            className="flex items-center gap-2 px-3 py-1.5 rounded-lg border border-[rgba(255,255,255,0.08)] text-xs text-[rgba(255,255,255,0.4)] hover:text-white hover:border-[rgba(255,255,255,0.2)] transition-colors"
          >
            <Settings2 className="w-3.5 h-3.5" />
            {showEditor ? "Close Editor" : "Edit Squad"}
          </button>
        )}
      </div>

      {/* Agent KPIs */}
      {isDeployed && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <div className="border border-[rgba(255,255,255,0.08)] rounded-xl p-4 bg-[#0A0A0A]">
            <div className="flex items-center gap-2 mb-1">
              <Users className="w-3.5 h-3.5 text-[rgba(255,255,255,0.3)]" />
              <span className="text-[10px] text-[rgba(255,255,255,0.4)] font-heading uppercase">Total</span>
            </div>
            <div className="text-xl font-heading font-bold text-white">{agents.length}</div>
          </div>
          <div className="border border-[rgba(255,255,255,0.08)] rounded-xl p-4 bg-[#0A0A0A]">
            <div className="flex items-center gap-2 mb-1">
              <Activity className="w-3.5 h-3.5 text-[#34C759]" />
              <span className="text-[10px] text-[rgba(255,255,255,0.4)] font-heading uppercase">Active</span>
            </div>
            <div className="text-xl font-heading font-bold text-[#34C759]">{activeCount}</div>
          </div>
          <div className="border border-[rgba(255,255,255,0.08)] rounded-xl p-4 bg-[#0A0A0A]">
            <div className="flex items-center gap-2 mb-1">
              <CheckCircle className="w-3.5 h-3.5 text-[rgba(255,255,255,0.3)]" />
              <span className="text-[10px] text-[rgba(255,255,255,0.4)] font-heading uppercase">Tasks Done</span>
            </div>
            <div className="text-xl font-heading font-bold text-white">{totalTasks}</div>
          </div>
          <div className="border border-[rgba(255,255,255,0.08)] rounded-xl p-4 bg-[#0A0A0A]">
            <div className="flex items-center gap-2 mb-1">
              <Zap className="w-3.5 h-3.5 text-[rgba(255,255,255,0.3)]" />
              <span className="text-[10px] text-[rgba(255,255,255,0.4)] font-heading uppercase">Recent Actions</span>
            </div>
            <div className="text-xl font-heading font-bold text-white">{recentActions.length}</div>
          </div>
        </div>
      )}

      {/* Consolidated integration hint — one subtle banner, not per-card */}
      {isDeployed && (allMissing.size > 0 || hasGoogleNeeded) && (
        <a
          href="/dashboard/integrations"
          className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[rgba(255,255,255,0.06)] bg-[rgba(255,255,255,0.02)] hover:border-[rgba(255,255,255,0.12)] transition-colors group"
        >
          <Link2 className="w-3.5 h-3.5 text-[rgba(255,255,255,0.2)] group-hover:text-[rgba(255,255,255,0.4)]" />
          <span className="text-[11px] text-[rgba(255,255,255,0.3)] group-hover:text-[rgba(255,255,255,0.5)]">
            Connect {[...Array.from(allMissing.values()), ...(hasGoogleNeeded ? ["Google Workspace"] : [])].join(", ")} to unlock more capabilities
          </span>
        </a>
      )}

      {/* Agent Detail Cards */}
      {isDeployed && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {agents.map((agent) => {
            const config = agent.config as Record<string, string> | null;
            const iconName = config?.icon || config?.emoji || "Shield";
            const color = config?.color || "#DA4E24";
            const IconComponent = getAgentIcon(iconName);
            const agentActions = recentActions.filter((a) => a.agent.toLowerCase() === agent.name.toLowerCase());
            const successCount = agentActions.filter((a) => a.status === "success").length;
            const isActive = agent.status === "active";

            return (
              <div key={agent.id} className="border border-[rgba(255,255,255,0.08)] rounded-xl bg-[#0A0A0A] p-5">
                <div className="flex items-center gap-3 mb-4">
                  <div
                    className="w-11 h-11 rounded-lg flex items-center justify-center"
                    style={{ backgroundColor: `${color}15`, border: `1px solid ${color}30` }}
                  >
                    <IconComponent className="w-5 h-5" style={{ color }} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-medium text-white">{agent.name}</div>
                    <div className="text-[11px] text-[rgba(255,255,255,0.4)]">{agent.agent_type}</div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <div className={`w-2 h-2 rounded-full ${isActive ? "bg-[#34C759] animate-pulse" : "bg-[#FFD60A]"}`} />
                    <span className="text-[10px] font-heading text-[rgba(255,255,255,0.4)] uppercase">{agent.status}</span>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 mb-3">
                  <div className="text-center py-2 rounded-lg bg-[rgba(255,255,255,0.02)]">
                    <div className="font-heading text-sm text-white">{agent.tasks_completed}</div>
                    <div className="text-[9px] text-[rgba(255,255,255,0.3)]">Done</div>
                  </div>
                  <div className="text-center py-2 rounded-lg bg-[rgba(255,255,255,0.02)]">
                    <div className="font-heading text-sm text-white">{agent.tasks_assigned}</div>
                    <div className="text-[9px] text-[rgba(255,255,255,0.3)]">Assigned</div>
                  </div>
                  <div className="text-center py-2 rounded-lg bg-[rgba(255,255,255,0.02)]">
                    <div className="font-heading text-sm text-white">{successCount}</div>
                    <div className="text-[9px] text-[rgba(255,255,255,0.3)]">Wins</div>
                  </div>
                </div>

                {agentActions.length > 0 && (
                  <div className="border-t border-[rgba(255,255,255,0.04)] pt-3 space-y-1.5">
                    <div className="text-[9px] text-[rgba(255,255,255,0.3)] font-heading uppercase">Recent</div>
                    {agentActions.slice(0, 3).map((action) => (
                      <div key={action.id} className="flex items-center justify-between gap-2">
                        <span className="text-[11px] text-[rgba(255,255,255,0.5)] truncate">{action.action}</span>
                        <span className={`text-[9px] font-heading px-1 py-0.5 rounded ${
                          action.status === "success" ? "text-[#34C759] bg-[rgba(52,199,89,0.1)]" :
                          action.status === "failure" ? "text-[#FF453A] bg-[rgba(255,69,58,0.1)]" :
                          "text-[rgba(255,255,255,0.3)] bg-[rgba(255,255,255,0.04)]"
                        }`}>{action.status}</span>
                      </div>
                    ))}
                  </div>
                )}

                {agent.last_active && (
                  <div className="mt-3 flex items-center gap-1.5">
                    <Clock className="w-3 h-3 text-[rgba(255,255,255,0.15)]" />
                    <span className="text-[10px] text-[rgba(255,255,255,0.2)]">
                      Last active {formatRelativeTime(agent.last_active)}
                    </span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Agent Manager — only show if no agents yet OR user clicked Edit */}
      {(!isDeployed || showEditor) && <AgentManager />}
    </div>
  );
}
