"use client";

import { Suspense, useState, useEffect, useCallback } from "react";
import { useSearchParams } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { Department } from "@/lib/skills";
import { Conversation } from "@/lib/supabase";
import { ChevronDown } from "lucide-react";
import ChatInterface from "@/components/ChatInterface";
import AgentActivitySidebar from "@/components/AgentActivitySidebar";

function ChatPageInner() {
  const searchParams = useSearchParams();
  const [department, setDepartment] = useState<Department>(
    (searchParams.get("department") as Department) || "sales"
  );
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConversation, setActiveConversation] = useState<string | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [dispatchedAgent, setDispatchedAgent] = useState<{ agent: string; time: number } | null>(null);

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
      const { action, id, department: dept } = (e as CustomEvent).detail;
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
      }
    }
    window.addEventListener("ultron:sidebar-action", onSidebarAction);
    return () => window.removeEventListener("ultron:sidebar-action", onSidebarAction);
  }, [conversations, activeConversation, userId, loadConversations]);

  const activeTitle = conversations.find(c => c.id === activeConversation)?.title;

  return (
    <div className="flex flex-col h-full">
      {/* Top bar — session name like Claude Code */}
      <div className="flex items-center justify-center px-4 py-2 border-b border-[rgba(255,255,255,0.06)] flex-shrink-0">
        <button className="flex items-center gap-1.5 hover:bg-[rgba(255,255,255,0.04)] px-3 py-1 rounded-lg transition-colors">
          <span className="text-sm text-[rgba(255,255,255,0.7)]">
            {activeTitle || "New session"}
          </span>
          <ChevronDown className="w-3 h-3 text-[rgba(255,255,255,0.3)]" />
        </button>
      </div>

      <div className="flex flex-1 min-h-0">
        {/* Chat area */}
        <div className="flex-1 flex flex-col">
          <ChatInterface
            conversationId={activeConversation}
            department={department}
            onConversationCreated={handleConversationCreated}
            onDepartmentChange={setDepartment}
            onAgentDispatched={(agent) => setDispatchedAgent({ agent, time: Date.now() })}
          />
        </div>

        {/* Right sidebar — live agent activity */}
        <AgentActivitySidebar dispatchedAgent={dispatchedAgent as { agent: "SENTINEL" | "CORTEX" | "SPECTER" | "STRIKER" | "PULSE"; time: number } | null} />
      </div>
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
