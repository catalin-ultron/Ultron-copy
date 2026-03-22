"use client";

import { Suspense, useState, useEffect, useCallback } from "react";
import { useSearchParams } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { Department } from "@/lib/skills";
import { Conversation } from "@/lib/supabase";
import ChatInterface from "@/components/ChatInterface";
import AgentActivitySidebar from "@/components/AgentActivitySidebar";
import { cn } from "@/lib/utils";
import { Trash2, Plus, ChevronDown, ChevronUp } from "lucide-react";

function ChatPageInner() {
  const searchParams = useSearchParams();
  const [department, setDepartment] = useState<Department>(
    (searchParams.get("department") as Department) || "sales"
  );
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConversation, setActiveConversation] = useState<string | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [dispatchedAgent, setDispatchedAgent] = useState<{ agent: string; time: number } | null>(null);
  const [historyOpen, setHistoryOpen] = useState(true);

  // Load conversations — called on mount and after creating/deleting
  const loadConversations = useCallback(async (uid: string, autoSelect?: boolean) => {
    const { data } = await supabase
      .from("conversations")
      .select("*")
      .eq("user_id", uid)
      .order("updated_at", { ascending: false });

    if (data) {
      setConversations(data);
      // Auto-select most recent conversation on first load
      if (autoSelect && data.length > 0) {
        setActiveConversation(data[0].id);
        if (data[0].department) setDepartment(data[0].department as Department);
      }
    }
  }, []);

  // On mount: get session, load conversations
  // If ?new=1 is set, start with a blank chat; otherwise auto-select most recent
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

  async function handleDeleteConversation(id: string, e: React.MouseEvent) {
    e.stopPropagation();
    if (!userId) return;
    await supabase.from("conversations").delete().eq("id", id).eq("user_id", userId);
    if (activeConversation === id) {
      setActiveConversation(null);
    }
    loadConversations(userId);
  }

  return (
    <div className="flex h-full">
      {/* Conversation history — collapsible panel */}
      <div className={cn(
        "shrink-0 border-r border-[rgba(255,255,255,0.06)] bg-[#0A0A0A] flex flex-col transition-all duration-200 overflow-hidden",
        historyOpen ? "w-56" : "w-0 border-r-0"
      )}>
        {/* Header: History toggle + New Chat */}
        <div className="px-3 py-2.5 border-b border-[rgba(255,255,255,0.06)] flex items-center gap-1.5 min-w-[224px]">
          <button
            onClick={() => setHistoryOpen(!historyOpen)}
            className="flex items-center gap-1.5 hover:bg-[rgba(255,255,255,0.04)] rounded px-1 py-0.5 transition-colors"
          >
            <span className="font-heading text-[10px] text-[rgba(255,255,255,0.55)] uppercase tracking-wider">History</span>
            <ChevronUp className="w-3 h-3 text-[rgba(255,255,255,0.3)]" />
          </button>
          <div className="flex-1" />
          <button
            onClick={() => setActiveConversation(null)}
            className="p-1 rounded hover:bg-[rgba(255,255,255,0.06)] text-[rgba(255,255,255,0.4)] hover:text-white transition-colors"
            title="New chat"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Conversation list */}
        <div className="flex-1 overflow-y-auto min-w-[224px]">
          {conversations.map((conv) => (
            <button
              key={conv.id}
              onClick={() => {
                setActiveConversation(conv.id);
                if (conv.department) setDepartment(conv.department as Department);
              }}
              className={cn(
                "w-full px-3 py-2 text-left border-b border-[rgba(255,255,255,0.03)] hover:bg-[rgba(255,255,255,0.03)] transition-colors group flex items-center gap-2",
                activeConversation === conv.id && "bg-[rgba(255,255,255,0.05)]"
              )}
            >
              <p className={cn(
                "text-xs truncate flex-1 min-w-0",
                activeConversation === conv.id ? "text-white" : "text-[rgba(255,255,255,0.5)]"
              )}>
                {conv.title || "New conversation"}
              </p>
              <button
                onClick={(e) => handleDeleteConversation(conv.id, e)}
                className="opacity-0 group-hover:opacity-100 p-0.5 text-[rgba(255,255,255,0.25)] hover:text-danger transition-all flex-shrink-0"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </button>
          ))}
          {conversations.length === 0 && (
            <div className="p-4 text-center">
              <p className="text-[11px] text-[rgba(255,255,255,0.3)]">No conversations yet</p>
            </div>
          )}
        </div>
      </div>

      {/* History expand button — visible when collapsed */}
      {!historyOpen && (
        <button
          onClick={() => setHistoryOpen(true)}
          className="shrink-0 flex items-center px-2 py-2 border-r border-[rgba(255,255,255,0.06)] bg-[#0A0A0A] hover:bg-[rgba(255,255,255,0.03)] transition-colors"
          title="Show history"
        >
          <ChevronDown className="w-3 h-3 text-[rgba(255,255,255,0.3)] rotate-[-90deg]" />
        </button>
      )}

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

      {/* Right sidebar — live agent activity (always visible) */}
      <AgentActivitySidebar dispatchedAgent={dispatchedAgent as { agent: "SENTINEL" | "CORTEX" | "SPECTER" | "STRIKER" | "PULSE"; time: number } | null} />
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
