"use client";

import { Suspense, useState, useEffect, useCallback } from "react";
import { useSearchParams } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { Department } from "@/lib/skills";
import { Conversation } from "@/lib/supabase";
import ChatInterface from "@/components/ChatInterface";
import AgentActivitySidebar from "@/components/AgentActivitySidebar";
import { Activity, LayoutGrid, DollarSign, Brain, Code2, Clock, Settings } from "lucide-react";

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
  const [pendingPanelTab, setPendingPanelTab] = useState<
    "activity" | "canvas" | "builder" | "preview" | "scheduled" | "deals" | "settings" | "brain"
  >("activity");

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
    <div className="flex h-full bg-[#1a1a1a]">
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
