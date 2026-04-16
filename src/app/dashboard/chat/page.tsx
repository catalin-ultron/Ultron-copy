"use client";

import { Suspense, useState, useEffect, useCallback } from "react";
import { useSearchParams } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { Department } from "@/lib/skills";
import { Conversation } from "@/lib/supabase";
import ChatInterface from "@/components/ChatInterface";
import AgentActivitySidebar from "@/components/AgentActivitySidebar";
import { Activity, LayoutGrid, DollarSign, Brain, Code2, Clock, Settings, PanelRightClose } from "lucide-react";
import { cn } from "@/lib/utils";

type RightPanelTab = "activity" | "canvas" | "builder" | "preview" | "scheduled" | "deals" | "settings" | "brain";

function ChatPageInner() {
  const searchParams = useSearchParams();
  const [department, setDepartment] = useState<Department>(
    (searchParams.get("department") as Department) || "sales"
  );
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConversation, setActiveConversation] = useState<string | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [dispatchedAgent, setDispatchedAgent] = useState<{ agent: string; time: number } | null>(null);
  const [chatIsEmpty, setChatIsEmpty] = useState(true);
  const [builderActive, setBuilderActive] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  // Which tab the user clicked in the collapsed rail — used as initial state when the
  // panel re-mounts, since AgentActivitySidebar is unmounted while collapsed (so
  // dispatching ultron:set-panel-tab before mount has no listener).
  const [pendingPanelTab, setPendingPanelTab] = useState<RightPanelTab>("activity");

  // Mirror of the panel's current tab + badge counts, broadcast by AgentActivitySidebar
  // via "ultron:panel-state". Used to render the static top-right corner tab cluster.
  const [panelTab, setPanelTab] = useState<RightPanelTab>("activity");
  const [panelBadges, setPanelBadges] = useState({
    deliverables: 0,
    deals: 0,
    sandboxArtifacts: 0,
    scheduledEnabled: 0,
    sandboxPreviewUrl: null as string | null,
  });
  useEffect(() => {
    function onPanelState(e: Event) {
      const d = (e as CustomEvent).detail || {};
      if (d.panelTab) setPanelTab(d.panelTab as RightPanelTab);
      setPanelBadges({
        deliverables: d.deliverablesCount ?? 0,
        deals: d.dealsCount ?? 0,
        sandboxArtifacts: d.sandboxArtifactsCount ?? 0,
        scheduledEnabled: d.scheduledEnabledCount ?? 0,
        sandboxPreviewUrl: d.sandboxPreviewUrl ?? null,
      });
    }
    window.addEventListener("ultron:panel-state", onPanelState);
    return () => window.removeEventListener("ultron:panel-state", onPanelState);
  }, []);
  const selectPanelTab = useCallback((tab: RightPanelTab) => {
    setPanelTab(tab); // optimistic highlight
    setPendingPanelTab(tab);
    setSidebarCollapsed(false);
    if (typeof window !== "undefined") {
      // If sidebar was already open, the mounted sidebar will hear this event.
      // If it was collapsed, it re-mounts with `initialPanelTab={pendingPanelTab}`.
      window.dispatchEvent(new CustomEvent("ultron:set-panel-tab", { detail: { tab } }));
    }
  }, []);

  useEffect(() => {
    const handler = () => setSidebarCollapsed(true);
    window.addEventListener("ultron:collapse-sidebar", handler);
    return () => window.removeEventListener("ultron:collapse-sidebar", handler);
  }, []);

  const loadConversations = useCallback(async (uid: string, autoSelect?: boolean) => {
    const { data } = await supabase
      .from("conversations")
      .select("*")
      .eq("user_id", uid)
      .order("updated_at", { ascending: false });

    if (data) {
      setConversations(data);
      if (autoSelect && data.length > 0) {
        setActiveConversation(data[0].id);
        if (data[0].department) setDepartment(data[0].department as Department);
      }
    }
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!session) return;
      setUserId(session.user.id);
      const isNew = searchParams.get("new") === "1";
      if (isNew) {
        setActiveConversation(null);
        loadConversations(session.user.id, false);
      } else {
        loadConversations(session.user.id, true);
      }
    });

    // Clean up Google OAuth redirect params
    if (searchParams.get("connected") || searchParams.get("google")) {
      window.history.replaceState({}, "", "/dashboard/chat");
    }
  }, [loadConversations, searchParams]);

  function handleConversationCreated(id: string) {
    setActiveConversation(id);
    if (userId) loadConversations(userId);
  }

  // Expose conversations + selection to sidebar via custom event
  useEffect(() => {
    const detail = { conversations, activeConversation, setActiveConversation, setDepartment, userId, loadConversations };
    window.dispatchEvent(new CustomEvent("ultron:chat-sessions", { detail }));

    // Listener for sidebar actions
    function onSidebarAction(e: Event) {
      const { action, id, department: dept, title } = (e as CustomEvent).detail;
      if (action === "select") {
        setActiveConversation(id);
        if (dept) setDepartment(dept as Department);
      } else if (action === "new") {
        setActiveConversation(null);
      } else if (action === "delete" && userId) {
        supabase.from("conversations").delete().eq("id", id).eq("user_id", userId).then(() => {
          if (activeConversation === id) setActiveConversation(null);
          loadConversations(userId);
        });
      } else if (action === "rename" && userId && title) {
        supabase.from("conversations").update({ title }).eq("id", id).eq("user_id", userId).then(() => {
          loadConversations(userId);
        });
      }
    }
    window.addEventListener("ultron:sidebar-action", onSidebarAction);
    return () => window.removeEventListener("ultron:sidebar-action", onSidebarAction);
  }, [conversations, activeConversation, userId, loadConversations]);

  return (
    // Page wrapper bg matches both panes so right-panel margins don't expose a darker color.
    <div className="flex h-full bg-[#1a1a1a] relative">
      {/* Chat area */}
      <div className="flex-1 flex flex-col min-w-0">
        <ChatInterface
          conversationId={activeConversation}
          department={department}
          onConversationCreated={handleConversationCreated}
          onDepartmentChange={setDepartment}
          onAgentDispatched={(agent) => setDispatchedAgent({ agent, time: Date.now() })}
          onEmptyStateChange={setChatIsEmpty}
        />
      </div>

      {/* Extend the chat topbar's bottom border fully across the right area. */}
      {!chatIsEmpty && (
        <div className="pointer-events-none absolute left-0 right-0 top-[44px] h-px bg-[rgba(255,255,255,0.06)] z-10" />
      )}

      {/* ── Static top-right panel-tab cluster ──
          Pinned to the viewport's top-right corner. Does NOT resize or move
          when the activity/builder panel width changes — it's absolutely
          positioned at the page wrapper level, not inside the chat column.
          Hidden when collapsed: the vertical rail inside the collapsed card
          takes over as the navigation in that state. */}
      {!chatIsEmpty && !sidebarCollapsed && (
        <div className="absolute top-2 right-3 z-30 flex items-center gap-1">
          {/* Grouped panel tabs */}
          <div className="inline-flex rounded-lg border border-[rgba(255,255,255,0.09)] bg-[#1a1a1a] overflow-hidden shrink-0">
            {(["activity", "canvas", "deals", "brain"] as RightPanelTab[]).map((tab, i) => {
              const isActive = panelTab === tab && !sidebarCollapsed;
              const label = tab.charAt(0).toUpperCase() + tab.slice(1);
              const dot = tab === "activity" ? "bg-green-500"
                : tab === "canvas" ? "bg-[#DA4E24]"
                : tab === "deals" ? "bg-[#DA4E24]"
                : "bg-purple-500";
              const badge = tab === "canvas" && panelBadges.deliverables > 0 ? panelBadges.deliverables
                : tab === "deals" && panelBadges.deals > 0 && !isActive ? panelBadges.deals
                : null;
              return (
                <button
                  key={tab}
                  type="button"
                  onClick={() => selectPanelTab(tab)}
                  className={cn(
                    "flex items-center gap-0.5 px-1.5 py-1.5 text-[10px] font-heading uppercase tracking-wide transition-all whitespace-nowrap",
                    i > 0 && "border-l border-[rgba(255,255,255,0.08)]",
                    isActive
                      ? "bg-[rgba(255,255,255,0.1)] text-white"
                      : "text-[rgba(255,255,255,0.5)] hover:text-white hover:bg-[rgba(255,255,255,0.05)]"
                  )}
                >
                  {isActive && <span className={`w-1 h-1 rounded-full shrink-0 ${dot} animate-pulse`} />}
                  {label}
                  {badge !== null && (
                    <span className="text-[9px] font-medium text-[rgba(255,255,255,0.4)] tabular-nums ml-0.5">{badge}</span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Builder */}
          <button
            type="button"
            onClick={() => selectPanelTab("builder")}
            className={cn(
              "relative flex items-center justify-center p-1.5 rounded-md transition-all shrink-0",
              panelTab === "builder" && !sidebarCollapsed
                ? "text-white bg-[rgba(255,255,255,0.08)]"
                : "text-[rgba(255,255,255,0.4)] hover:text-white hover:bg-[rgba(255,255,255,0.07)]"
            )}
            title="Builder View"
          >
            <Code2 className="w-3.5 h-3.5" />
            {panelBadges.sandboxArtifacts > 0 && !(panelTab === "builder" && !sidebarCollapsed) && (
              <span className="absolute -top-0.5 -right-0.5 w-1.5 h-1.5 rounded-full bg-[#DA4E24]" />
            )}
          </button>

          {/* Sandbox preview "View" pill — only when a preview URL exists */}
          {panelBadges.sandboxPreviewUrl && (
            <button
              type="button"
              onClick={() => selectPanelTab("preview")}
              className={cn(
                "flex items-center gap-1 px-2 py-1.5 text-[10px] font-heading uppercase tracking-wider rounded-md border transition-all shrink-0",
                panelTab === "preview" && !sidebarCollapsed
                  ? "text-white bg-[rgba(255,255,255,0.08)] border-[rgba(255,255,255,0.15)]"
                  : "text-[rgba(255,255,255,0.4)] border-[rgba(255,255,255,0.08)] hover:text-white hover:bg-[rgba(255,255,255,0.05)]"
              )}
            >
              <span className="w-1.5 h-1.5 rounded-full bg-green-400 animate-pulse" />
              View
            </button>
          )}

          {/* Scheduled */}
          <button
            type="button"
            onClick={() => selectPanelTab("scheduled")}
            className={cn(
              "relative flex items-center justify-center p-1.5 rounded-md transition-all shrink-0",
              panelTab === "scheduled" && !sidebarCollapsed
                ? "text-white bg-[rgba(255,255,255,0.08)]"
                : "text-[rgba(255,255,255,0.4)] hover:text-white hover:bg-[rgba(255,255,255,0.07)]"
            )}
            title="Scheduled"
          >
            <Clock className="w-3.5 h-3.5" />
            {panelBadges.scheduledEnabled > 0 && !(panelTab === "scheduled" && !sidebarCollapsed) && (
              <span className="absolute -top-0.5 -right-0.5 w-1.5 h-1.5 rounded-full bg-blue-500" />
            )}
          </button>

          {/* Settings */}
          <button
            type="button"
            onClick={() => selectPanelTab("settings")}
            className={cn(
              "flex items-center justify-center p-1.5 rounded-md transition-all shrink-0",
              panelTab === "settings" && !sidebarCollapsed
                ? "text-white bg-[rgba(255,255,255,0.08)]"
                : "text-[rgba(255,255,255,0.4)] hover:text-white hover:bg-[rgba(255,255,255,0.07)]"
            )}
            title="Settings"
          >
            <Settings className="w-3.5 h-3.5" />
          </button>

          {/* Minimize panel */}
          <button
            type="button"
            onClick={() => setSidebarCollapsed(true)}
            className="flex items-center justify-center p-1.5 rounded-md text-[rgba(255,255,255,0.35)] hover:text-white hover:bg-[rgba(255,255,255,0.07)] transition-all shrink-0"
            title="Minimize panel"
          >
            <PanelRightClose className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Right sidebar — floating card. Starts BELOW the topbar (mt-14) so the
          topbar visually extends across the full width (both columns share #1a1a1a). */}
      {!chatIsEmpty && (
        <div
          className="shrink-0 mt-14 mb-4 mr-4 ml-2 rounded-xl border border-[rgba(255,255,255,0.18)] bg-[#1a1a1a] transition-[width] duration-300 ease-out relative overflow-hidden"
          style={{
            width: sidebarCollapsed ? 36 : builderActive ? "50%" : 350,
          }}
        >
          {sidebarCollapsed ? (
            /* Collapsed rail — vertical icon-only tab list. Click any icon to
               expand the panel and switch directly to that view. */
            <div className="flex flex-col items-center gap-0.5 pt-2">
              {([
                { id: "activity",  icon: Activity,    label: "Activity" },
                { id: "canvas",    icon: LayoutGrid,  label: "Canvas" },
                { id: "deals",     icon: DollarSign,  label: "Deals" },
                { id: "brain",     icon: Brain,       label: "Brain" },
                { id: "builder",   icon: Code2,       label: "Coding" },
                { id: "scheduled", icon: Clock,       label: "Scheduled" },
                { id: "settings",  icon: Settings,    label: "Settings" },
              ] as const).map(({ id, icon: Icon, label }) => (
                <button
                  key={id}
                  onClick={() => {
                    setPendingPanelTab(id);
                    setSidebarCollapsed(false);
                  }}
                  className="flex items-center justify-center w-8 h-8 rounded-md text-[rgba(255,255,255,0.5)] hover:text-white hover:bg-[rgba(255,255,255,0.07)] transition-all"
                  title={label}
                >
                  <Icon className="w-3.5 h-3.5" />
                </button>
              ))}
            </div>
          ) : (
            <AgentActivitySidebar
              dispatchedAgent={dispatchedAgent as { agent: "SENTINEL" | "CORTEX" | "SPECTER" | "STRIKER" | "PULSE"; time: number } | null}
              onBuilderActiveChange={setBuilderActive}
              initialPanelTab={pendingPanelTab}
            />
          )}
        </div>
      )}
    </div>
  );
}

export default function ChatPage() {
  return (
    <Suspense
      fallback={
        <div className="flex items-center justify-center h-full">
          <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin" />
        </div>
      }
    >
      <ChatPageInner />
    </Suspense>
  );
}
