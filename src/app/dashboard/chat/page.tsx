"use client";

import { Suspense, useState, useEffect, useCallback } from "react";
import { useSearchParams } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { Department } from "@/lib/skills";
import { Conversation } from "@/lib/supabase";
import ChatInterface from "@/components/ChatInterface";
import AgentActivitySidebar from "@/components/AgentActivitySidebar";
import { PanelRightOpen } from "lucide-react";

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

      {/* Right sidebar — floating card. No bg-color change around it: wrapper is #1a1a1a too,
          so the float effect comes purely from the brighter border + rounded corners. */}
      {!chatIsEmpty && (
        <div
          className="shrink-0 mt-2 mb-2 mr-3 ml-2 rounded-xl border border-[rgba(255,255,255,0.18)] bg-[#1a1a1a] transition-[width] duration-300 ease-out relative overflow-hidden"
          style={{
            width: sidebarCollapsed ? 36 : builderActive ? "50%" : 350,
          }}
        >
          {sidebarCollapsed ? (
            /* Collapsed strip — just the expand button at the top */
            <div className="flex flex-col items-center pt-[9px]">
              <button
                onClick={() => setSidebarCollapsed(false)}
                className="flex items-center justify-center p-1.5 rounded-md text-[rgba(255,255,255,0.35)] hover:text-white hover:bg-[rgba(255,255,255,0.07)] transition-all"
                title="Show panel"
              >
                <PanelRightOpen className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <AgentActivitySidebar
              dispatchedAgent={dispatchedAgent as { agent: "SENTINEL" | "CORTEX" | "SPECTER" | "STRIKER" | "PULSE"; time: number } | null}
              onBuilderActiveChange={setBuilderActive}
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
