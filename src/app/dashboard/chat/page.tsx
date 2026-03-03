"use client";

import { Suspense, useState, useEffect, useCallback } from "react";
import { useSearchParams } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { Department } from "@/lib/skills";
import { Conversation } from "@/lib/supabase";
import ChatInterface from "@/components/ChatInterface";
import AgentActivitySidebar from "@/components/AgentActivitySidebar";
import { cn, formatRelativeTime } from "@/lib/utils";
import { Plus, MessageSquare, Trash2, PanelLeftClose, PanelLeft } from "lucide-react";

function ChatPageInner() {
  const searchParams = useSearchParams();
  const [department, setDepartment] = useState<Department>(
    (searchParams.get("department") as Department) || "sales"
  );
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConversation, setActiveConversation] = useState<string | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);
  const [dispatchedAgent, setDispatchedAgent] = useState<string | null>(null);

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

  // On mount: get session, load conversations, auto-select the most recent
  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!session) return;
      setUserId(session.user.id);
      loadConversations(session.user.id, true);
    });
  }, [loadConversations]);

  function handleNewConversation() {
    setActiveConversation(null);
  }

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
      {/* Conversation history sidebar */}
      <div
        className={cn(
          "border-r border-[rgba(255,255,255,0.06)] bg-[#0A0A0A] flex flex-col transition-all duration-300 overflow-hidden",
          sidebarOpen ? "w-64" : "w-0"
        )}
      >
        <div className="p-3 border-b border-[rgba(255,255,255,0.06)]">
          <button
            onClick={handleNewConversation}
            className="w-full flex items-center justify-center gap-2 text-xs font-medium py-2 px-3 rounded-lg border border-[rgba(255,255,255,0.08)] text-white hover:bg-[rgba(255,255,255,0.04)] transition-all"
          >
            <Plus className="w-3.5 h-3.5" />
            New conversation
          </button>
        </div>
        <div className="flex-1 overflow-y-auto">
          {conversations.map((conv) => (
            <button
              key={conv.id}
              onClick={() => {
                setActiveConversation(conv.id);
                if (conv.department) setDepartment(conv.department as Department);
              }}
              className={cn(
                "w-full px-3 py-3 text-left border-b border-[rgba(255,255,255,0.04)] hover:bg-[rgba(255,255,255,0.03)] transition-colors group flex items-start gap-2",
                activeConversation === conv.id && "bg-[rgba(255,255,255,0.04)]"
              )}
            >
              <MessageSquare className="w-3.5 h-3.5 text-[rgba(255,255,255,0.25)] flex-shrink-0 mt-0.5" />
              <div className="flex-1 min-w-0">
                <p className="text-xs text-white truncate">
                  {conv.title || "New conversation"}
                </p>
                <p className="text-[10px] text-[rgba(255,255,255,0.3)] mt-0.5">
                  {formatRelativeTime(conv.updated_at)}
                </p>
              </div>
              <button
                onClick={(e) => handleDeleteConversation(conv.id, e)}
                className="opacity-0 group-hover:opacity-100 p-1 text-[rgba(255,255,255,0.25)] hover:text-danger transition-all"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </button>
          ))}
          {conversations.length === 0 && (
            <div className="p-4 text-center">
              <p className="text-[11px] text-[rgba(255,255,255,0.25)]">No conversations yet</p>
            </div>
          )}
        </div>
      </div>

      {/* Chat area */}
      <div className="flex-1 flex flex-col relative">
        {/* Subtle toggle button */}
        <button
          onClick={() => setSidebarOpen(!sidebarOpen)}
          className="absolute top-4 left-4 z-10 p-2 rounded-lg text-[rgba(255,255,255,0.25)] hover:text-[rgba(255,255,255,0.5)] hover:bg-[rgba(255,255,255,0.04)] transition-all"
        >
          {sidebarOpen ? <PanelLeftClose className="w-4 h-4" /> : <PanelLeft className="w-4 h-4" />}
        </button>

        <ChatInterface
          conversationId={activeConversation}
          department={department}
          onConversationCreated={handleConversationCreated}
          onDepartmentChange={setDepartment}
          onAgentDispatched={(agent) => setDispatchedAgent(agent)}
        />
      </div>

      {/* Right sidebar — live agent activity (always visible) */}
      <AgentActivitySidebar dispatchedAgent={dispatchedAgent as "SENTINEL" | "CORTEX" | "SPECTER" | "STRIKER" | "PULSE" | null} />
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
