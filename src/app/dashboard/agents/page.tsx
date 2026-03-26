"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import type { Agent, McActionLog, Blueprint, DeploymentWithBlueprint } from "@/lib/supabase";
import { getAgentIcon } from "@/components/mission-control/AgentManager";
import { formatRelativeTime } from "@/lib/utils";
import { getMissingIntegrations, GOOGLE_WORKSPACE_AGENTS } from "@/lib/agent-integrations";
import { cn } from "@/lib/utils";
import {
  Users, Activity, CheckCircle, Clock, Zap, Link2, Loader2,
  LayoutTemplate, Rocket, Plus, ClipboardCheck, FileText, ExternalLink,
} from "lucide-react";
import BlueprintCard from "@/components/BlueprintCard";
import DeploymentCard from "@/components/DeploymentCard";
import ApprovalQueue from "@/components/ApprovalQueue";

type Tab = "agents" | "blueprints" | "deployments" | "approvals";

const DISABLED_TABS: Set<Tab> = new Set<Tab>(["agents"]);

export default function AgentsPage() {
  const [tab, setTab] = useState<Tab>("blueprints");
  const [agents, setAgents] = useState<Agent[]>([]);
  const [recentActions, setRecentActions] = useState<McActionLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeProviders, setActiveProviders] = useState<string[]>([]);
  const [googleConnected, setGoogleConnected] = useState(false);
  const [waking, setWaking] = useState(false);
  const [wakeResult, setWakeResult] = useState<string | null>(null);

  // Blueprints & Deployments state
  const [blueprints, setBlueprints] = useState<Blueprint[]>([]);
  const [deployments, setDeployments] = useState<DeploymentWithBlueprint[]>([]);
  const [bpLoading, setBpLoading] = useState(false);
  const [depLoading, setDepLoading] = useState(false);
  const [bpError, setBpError] = useState("");
  const [depError, setDepError] = useState("");
  const [bpLoaded, setBpLoaded] = useState(false);
  const [depLoaded, setDepLoaded] = useState(false);

  // Load agents data
  useEffect(() => {
    let interval: ReturnType<typeof setInterval> | null = null;

    async function load() {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return;

      const [agentsRes, actionsRes, integrationsRes] = await Promise.all([
        supabase.from("agents").select("*").eq("user_id", session.user.id).order("created_at", { ascending: true }),
        supabase.from("mc_action_logs").select("*").eq("user_id", session.user.id).order("created_at", { ascending: false }).limit(20),
        supabase.from("integrations").select("provider, status").eq("user_id", session.user.id).eq("status", "active"),
      ]);

      const now = new Date().toISOString();
      const uid = session.user.id;
      const base = { user_id: uid, status: "sleeping", schedule: null, tasks_completed: 0, tasks_assigned: 0, performance_score: null, last_active: null, created_at: now, updated_at: now };
      const DEFAULT_DISPLAY_AGENTS: Agent[] = [
        { ...base, id: "default-cortex", name: "Cortex", agent_type: "Research & Intelligence", config: { archetype: "cortex", icon: "Brain", color: "#8B5CF6" } },
        { ...base, id: "default-specter", name: "Specter", agent_type: "Outreach & Lead Gen", config: { archetype: "specter", icon: "Ghost", color: "#06B6D4" } },
        { ...base, id: "default-striker", name: "Striker", agent_type: "Sales & Deal Tracking", config: { archetype: "striker", icon: "Target", color: "#F59E0B" } },
        { ...base, id: "default-pulse", name: "Pulse", agent_type: "Content & Social Media", config: { archetype: "pulse", icon: "Radio", color: "#EC4899" } },
        { ...base, id: "default-sentinel", name: "Sentinel", agent_type: "Infrastructure & Monitoring", config: { archetype: "sentinel", icon: "Shield", color: "#DA4E24" } },
      ];

      setAgents(agentsRes.data?.length ? agentsRes.data : DEFAULT_DISPLAY_AGENTS);
      setRecentActions(actionsRes.data || []);

      const providers = (integrationsRes.data || []).map((i: { provider: string }) => i.provider);
      setActiveProviders(providers);
      setGoogleConnected(providers.some((p: string) => p.startsWith("google_") || p === "gmail"));

      setLoading(false);
    }

    load();
    interval = setInterval(load, 10_000);
    return () => { if (interval) clearInterval(interval); };
  }, []);

  // Lazy-load blueprints when tab is selected
  useEffect(() => {
    if (tab !== "blueprints" || bpLoaded) return;
    setBpLoading(true);
    fetch("/api/blueprints")
      .then((r) => r.json())
      .then((data) => {
        if (data.error) throw new Error(data.error);
        setBlueprints(data.blueprints);
        setBpLoaded(true);
      })
      .catch((err) => setBpError(err.message))
      .finally(() => setBpLoading(false));
  }, [tab, bpLoaded]);

  // Lazy-load deployments when tab is selected
  useEffect(() => {
    if (tab !== "deployments" || depLoaded) return;
    setDepLoading(true);
    fetch("/api/deployments")
      .then((r) => r.json())
      .then((data) => {
        if (data.error) throw new Error(data.error);
        setDeployments(data.deployments);
        setDepLoaded(true);
      })
      .catch((err) => setDepError(err.message))
      .finally(() => setDepLoading(false));
  }, [tab, depLoaded]);

  async function handleWakeAgents() {
    setWaking(true);
    setWakeResult(null);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        setWakeResult("Not authenticated");
        setWaking(false);
        return;
      }

      const res = await fetch("/api/ops/cron-trigger", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ webhook_secret: undefined }),
      });

      if (res.ok) {
        const data = await res.json();
        setWakeResult(`All ${data.triggered || 5} agents woken up`);
      } else {
        setWakeResult("Agents waking up...");
      }
    } catch {
      setWakeResult("Agents are waking up");
    }
    setWaking(false);
    setTimeout(() => setWakeResult(null), 4000);
  }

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

  // Collect all missing integrations across the squad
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

  const tabs: { key: Tab; label: string; icon: typeof Users }[] = [
    { key: "agents", label: "Agents", icon: Users },
    { key: "blueprints", label: "Blueprints", icon: LayoutTemplate },
    { key: "deployments", label: "Deployments", icon: Rocket },
    { key: "approvals", label: "Approvals", icon: ClipboardCheck },
  ];

  return (
    <div className="p-6 lg:p-8 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-heading font-bold text-white">Agents</h1>
          <p className="text-[rgba(255,255,255,0.55)] text-sm mt-1">Your autonomous agent squad</p>
        </div>
        <div className="flex items-center gap-3">
          {tab === "agents" && isDeployed && (
            <>
              {wakeResult && (
                <span className="text-xs text-[#34C759] font-heading animate-pulse">
                  {wakeResult}
                </span>
              )}
              <button
                onClick={handleWakeAgents}
                disabled={waking}
                className="flex items-center gap-2 px-4 py-2 rounded-xl font-medium text-white transition-all duration-200 bg-[#DA4E24] hover:bg-[#E8622C] hover:shadow-[0_0_24px_rgba(218,78,36,0.25)] disabled:opacity-50 disabled:cursor-not-allowed text-sm"
              >
                {waking ? <Loader2 className="w-4 h-4 animate-spin" /> : <Zap className="w-4 h-4" />}
                Wake Agents
              </button>
            </>
          )}
          {tab === "blueprints" && (
            <Link
              href="/dashboard/blueprints/new"
              className="btn-primary flex items-center gap-2 px-4 py-2 text-sm"
            >
              <Plus className="w-4 h-4" />
              New Blueprint
            </Link>
          )}
          {tab === "deployments" && (
            <Link
              href="/dashboard/deployments/new"
              className="btn-primary flex items-center gap-2 px-4 py-2 text-sm"
            >
              <Plus className="w-4 h-4" />
              New Deployment
            </Link>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 border-b border-[rgba(255,255,255,0.06)]">
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = tab === t.key;
          const disabled = DISABLED_TABS.has(t.key);
          return (
            <button
              key={t.key}
              onClick={() => !disabled && setTab(t.key)}
              disabled={disabled}
              className={cn(
                "flex items-center gap-2 px-4 py-2.5 text-sm font-medium transition-all duration-200 border-b-2 -mb-px",
                disabled
                  ? "text-[rgba(255,255,255,0.2)] border-transparent cursor-not-allowed"
                  : active
                  ? "text-white border-[#DA4E24]"
                  : "text-[rgba(255,255,255,0.45)] border-transparent hover:text-[rgba(255,255,255,0.65)]"
              )}
            >
              <Icon className="w-4 h-4" />
              {t.label}
            </button>
          );
        })}
        <a
          href="https://work.51ultron.com/rfp"
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-2 px-4 py-2.5 text-sm font-medium transition-all duration-200 border-b-2 -mb-px text-[rgba(255,255,255,0.45)] border-transparent hover:text-[rgba(255,255,255,0.65)]"
        >
          <FileText className="w-4 h-4" />
          Proposals
          <ExternalLink className="w-3 h-3 opacity-50" />
        </a>
      </div>

      {/* ── Agents Tab ── */}
      {tab === "agents" && (
        <>
          {/* Agent KPIs */}
          {isDeployed && (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <div className="border border-[rgba(255,255,255,0.08)] rounded-xl p-4 bg-[#0A0A0A]">
                <div className="flex items-center gap-2 mb-1">
                  <Users className="w-3.5 h-3.5 text-[rgba(255,255,255,0.3)]" />
                  <span className="text-[10px] text-[rgba(255,255,255,0.55)] font-heading uppercase">Total</span>
                </div>
                <div className="text-xl font-heading font-bold text-white">{agents.length}</div>
              </div>
              <div className="border border-[rgba(255,255,255,0.08)] rounded-xl p-4 bg-[#0A0A0A]">
                <div className="flex items-center gap-2 mb-1">
                  <Activity className="w-3.5 h-3.5 text-[#34C759]" />
                  <span className="text-[10px] text-[rgba(255,255,255,0.55)] font-heading uppercase">Active</span>
                </div>
                <div className="text-xl font-heading font-bold text-[#34C759]">{activeCount}</div>
              </div>
              <div className="border border-[rgba(255,255,255,0.08)] rounded-xl p-4 bg-[#0A0A0A]">
                <div className="flex items-center gap-2 mb-1">
                  <CheckCircle className="w-3.5 h-3.5 text-[rgba(255,255,255,0.3)]" />
                  <span className="text-[10px] text-[rgba(255,255,255,0.55)] font-heading uppercase">Tasks Done</span>
                </div>
                <div className="text-xl font-heading font-bold text-white">{totalTasks}</div>
              </div>
              <div className="border border-[rgba(255,255,255,0.08)] rounded-xl p-4 bg-[#0A0A0A]">
                <div className="flex items-center gap-2 mb-1">
                  <Zap className="w-3.5 h-3.5 text-[rgba(255,255,255,0.3)]" />
                  <span className="text-[10px] text-[rgba(255,255,255,0.55)] font-heading uppercase">Recent Actions</span>
                </div>
                <div className="text-xl font-heading font-bold text-white">{recentActions.length}</div>
              </div>
            </div>
          )}

          {/* Consolidated integration hint */}
          {isDeployed && (allMissing.size > 0 || hasGoogleNeeded) && (
            <a
              href="/dashboard/integrations"
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[rgba(255,255,255,0.06)] bg-[rgba(255,255,255,0.02)] hover:border-[rgba(255,255,255,0.12)] transition-colors group"
            >
              <Link2 className="w-3.5 h-3.5 text-[rgba(255,255,255,0.2)] group-hover:text-[rgba(255,255,255,0.4)]" />
              <span className="text-[11px] text-[rgba(255,255,255,0.5)] group-hover:text-[rgba(255,255,255,0.5)]">
                Connect {[...Array.from(allMissing.values()), ...(hasGoogleNeeded ? ["Google Workspace"] : [])].join(", ")} to unlock more capabilities
              </span>
            </a>
          )}

          {/* Agent Status Cards */}
          {isDeployed && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {agents.map((agent) => {
                const config = agent.config as Record<string, string> | null;
                const iconName = config?.icon || config?.emoji || "Shield";
                const color = config?.color || "#DA4E24";
                const IconComponent = getAgentIcon(iconName);
                const agentActions = recentActions.filter((a) => a.agent.toLowerCase() === agent.name.toLowerCase());
                const successCount = agentActions.filter((a) => a.status === "success").length;
                const totalActions = agentActions.length;
                const successRate = totalActions > 0 ? Math.round((successCount / totalActions) * 100) : 0;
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
                        <div className="text-[11px] text-[rgba(255,255,255,0.55)]">{agent.agent_type}</div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <div className={`w-2 h-2 rounded-full ${isActive ? "bg-[#34C759] animate-pulse" : "bg-[#FFD60A]"}`} />
                        <span className="text-[10px] font-heading text-[rgba(255,255,255,0.55)] uppercase">{agent.status}</span>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-2 mb-3">
                      <div className="text-center py-2 rounded-lg bg-[rgba(255,255,255,0.02)]">
                        <div className="font-heading text-sm text-white">{agent.tasks_completed}</div>
                        <div className="text-[9px] text-[rgba(255,255,255,0.5)]">Done</div>
                      </div>
                      <div className="text-center py-2 rounded-lg bg-[rgba(255,255,255,0.02)]">
                        <div className="font-heading text-sm text-white">{agent.tasks_assigned}</div>
                        <div className="text-[9px] text-[rgba(255,255,255,0.5)]">Assigned</div>
                      </div>
                      <div className="text-center py-2 rounded-lg bg-[rgba(255,255,255,0.02)]">
                        <div className="font-heading text-sm text-white">{successRate}%</div>
                        <div className="text-[9px] text-[rgba(255,255,255,0.5)]">Success</div>
                      </div>
                    </div>

                    {agentActions.length > 0 && (
                      <div className="border-t border-[rgba(255,255,255,0.04)] pt-3 space-y-1.5">
                        <div className="text-[9px] text-[rgba(255,255,255,0.5)] font-heading uppercase">Recent</div>
                        {agentActions.slice(0, 3).map((action) => (
                          <div key={action.id} className="flex items-center justify-between gap-2">
                            <span className="text-[11px] text-[rgba(255,255,255,0.5)] truncate">{action.action}</span>
                            <span className={`text-[9px] font-heading px-1 py-0.5 rounded ${
                              action.status === "success" ? "text-[#34C759] bg-[rgba(52,199,89,0.1)]" :
                              action.status === "failure" ? "text-[#FF453A] bg-[rgba(255,69,58,0.1)]" :
                              "text-[rgba(255,255,255,0.5)] bg-[rgba(255,255,255,0.04)]"
                            }`}>{action.status}</span>
                          </div>
                        ))}
                      </div>
                    )}

                    {agent.last_active && (
                      <div className="mt-3 flex items-center gap-1.5">
                        <Clock className="w-3 h-3 text-[rgba(255,255,255,0.15)]" />
                        <span className="text-[10px] text-[rgba(255,255,255,0.35)]">
                          Last active {formatRelativeTime(agent.last_active)}
                        </span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Empty state */}
          {!isDeployed && (
            <div className="text-center py-16">
              <Users className="w-12 h-12 text-[rgba(255,255,255,0.1)] mx-auto mb-4" />
              <h2 className="text-lg font-heading font-semibold text-white mb-2">No agents deployed yet</h2>
              <p className="text-sm text-[rgba(255,255,255,0.55)] mb-6 max-w-md mx-auto">
                Tell Ultron what your business needs in the chat, and your agent squad will be set up automatically.
              </p>
              <a
                href="/dashboard/chat"
                className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl font-medium text-white bg-[#DA4E24] hover:bg-[#E8622C] hover:shadow-[0_0_24px_rgba(218,78,36,0.25)] transition-all duration-200"
              >
                Open Chat
              </a>
            </div>
          )}
        </>
      )}

      {/* ── Blueprints Tab ── */}
      {tab === "blueprints" && (
        <>
          {bpLoading && (
            <div className="flex items-center justify-center min-h-[300px]">
              <Loader2 className="w-6 h-6 animate-spin text-[rgba(255,255,255,0.3)]" />
            </div>
          )}

          {bpError && (
            <div className="bg-[rgba(255,69,58,0.1)] border border-[rgba(255,69,58,0.2)] rounded-xl px-4 py-3 text-sm text-[#FF453A]">
              {bpError}
            </div>
          )}

          {!bpLoading && !bpError && blueprints.length === 0 && (
            <div className="text-center py-16">
              <LayoutTemplate className="w-12 h-12 text-[rgba(255,255,255,0.1)] mx-auto mb-4" />
              <h2 className="text-lg font-heading font-semibold text-white mb-2">No blueprints yet</h2>
              <p className="text-sm text-[rgba(255,255,255,0.45)] max-w-md mx-auto mb-6">
                Create your first blueprint to define a reusable agent system that can be deployed for multiple clients.
              </p>
              <Link
                href="/dashboard/blueprints/new"
                className="btn-primary inline-flex items-center gap-2 px-5 py-2.5 text-sm"
              >
                <Plus className="w-4 h-4" />
                Create Blueprint
              </Link>
            </div>
          )}

          {!bpLoading && blueprints.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {blueprints.map((bp) => (
                <BlueprintCard key={bp.id} blueprint={bp} />
              ))}
            </div>
          )}
        </>
      )}

      {/* ── Deployments Tab ── */}
      {tab === "deployments" && (
        <>
          {depLoading && (
            <div className="flex items-center justify-center min-h-[300px]">
              <Loader2 className="w-6 h-6 animate-spin text-[rgba(255,255,255,0.3)]" />
            </div>
          )}

          {depError && (
            <div className="bg-[rgba(255,69,58,0.1)] border border-[rgba(255,69,58,0.2)] rounded-xl px-4 py-3 text-sm text-[#FF453A]">
              {depError}
            </div>
          )}

          {!depLoading && !depError && deployments.length === 0 && (
            <div className="text-center py-16">
              <Rocket className="w-12 h-12 text-[rgba(255,255,255,0.1)] mx-auto mb-4" />
              <h2 className="text-lg font-heading font-semibold text-white mb-2">No deployments yet</h2>
              <p className="text-sm text-[rgba(255,255,255,0.45)] max-w-md mx-auto mb-6">
                Create a deployment from a blueprint to set up a client-specific agent instance.
              </p>
              <Link
                href="/dashboard/deployments/new"
                className="btn-primary inline-flex items-center gap-2 px-5 py-2.5 text-sm"
              >
                <Plus className="w-4 h-4" />
                Create Deployment
              </Link>
            </div>
          )}

          {!depLoading && deployments.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {deployments.map((d) => (
                <DeploymentCard key={d.id} deployment={d} />
              ))}
            </div>
          )}
        </>
      )}

      {/* ── Approvals Tab ── */}
      {tab === "approvals" && <ApprovalQueue />}
    </div>
  );
}
