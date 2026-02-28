"use client";

import { Suspense, useState, useEffect, useCallback, useRef } from "react";
import { useSearchParams } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { Department } from "@/lib/skills";
import ChatInterface, { ChatInterfaceHandle } from "@/components/ChatInterface";
import { AgentLivePanel, AgentId } from "@/components/AgentLivePanel";
import { cn, formatRelativeTime } from "@/lib/utils";
import { Plus, MessageSquare, Trash2 } from "lucide-react";

type ConversationItem = {
  id: string;
  updated_at: string;
  preview: string;
  department: string | null;
};

function ChatPageInner() {
  const searchParams = useSearchParams();
  const [department, setDepartment] = useState<Department>(
    (searchParams.get("department") as Department) || "sales"
  );
  const [conversations, setConversations] = useState<ConversationItem[]>([]);
  const [activeConversation, setActiveConversation] = useState<string | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [panelOpen, setPanelOpen] = useState(false);
  const [panelAgent, setPanelAgent] = useState<AgentId | null>(null);
  const chatRef = useRef<ChatInterfaceHandle>(null);

  const loadConversations = useCallback(async (): Promise<ConversationItem[]> => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.access_token) return [];

    const res = await fetch("/api/chat/conversations", {
      headers: { Authorization: `Bearer ${session.access_token}` },
    });
    if (!res.ok) return [];
    const data = await res.json();
    const convs: ConversationItem[] = data.conversations || [];
    setConversations(convs);
    return convs;
  }, []);

  // On mount: get session, load conversation list, restore last active conversation.
  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!session) return;
      const uid = session.user.id;
      setUserId(uid);
      loadConversations().then((convs) => {
        const saved = localStorage.getItem(`ultron:lastConvId:${uid}`);
        if (saved) {
          const match = convs.find((c) => c.id === saved);
          if (match) {
            chatRef.current?.setFromSidebar();
            setActiveConversation(match.id);
            if (match.department) setDepartment(match.department as Department);
          }
        }
      });
    });
  }, [loadConversations]);

  function handleNewConversation() {
    setActiveConversation(null);
    if (userId) localStorage.removeItem(`ultron:lastConvId:${userId}`);
  }

  function handleConversationCreated(id: string) {
    setActiveConversation(id);
    if (userId) localStorage.setItem(`ultron:lastConvId:${userId}`, id);
    loadConversations();
  }

  async function handleDeleteConversation(id: string, e: React.MouseEvent) {
    e.stopPropagation();
    if (!userId) return;
    await supabase.from("conversations").delete().eq("id", id).eq("user_id", userId);
    if (activeConversation === id) setActiveConversation(null);
    loadConversations();
  }

  function handleTaskConfirmed(agentName: string) {
    const agentLower = agentName.toLowerCase() as AgentId;
    setPanelAgent(agentLower);
    setPanelOpen(true);
  }

  return (
    <div className="flex h-full overflow-hidden">
      {/* Left panel — always visible, 250px */}
      <div className="w-[250px] flex-shrink-0 border-r border-[rgba(255,255,255,0.06)] bg-[#0A0A0A] flex flex-col">
        {/* New Chat button */}
        <div className="p-3 border-b border-[rgba(255,255,255,0.06)]">
          <button
            onClick={handleNewConversation}
            className="w-full flex items-center justify-center gap-2 text-xs font-medium py-2 px-3 rounded-lg border border-[rgba(255,255,255,0.08)] text-white hover:bg-[rgba(255,255,255,0.04)] transition-all"
          >
            <Plus className="w-3.5 h-3.5" />
            New Chat
          </button>
        </div>

        {/* Conversation list — max 20, scroll if more */}
        <div className="flex-1 overflow-y-auto">
          {conversations.map((conv) => (
            <button
              key={conv.id}
              onClick={() => {
                chatRef.current?.setFromSidebar();
                setActiveConversation(conv.id);
                if (conv.department) setDepartment(conv.department as Department);
                if (userId) localStorage.setItem(`ultron:lastConvId:${userId}`, conv.id);
              }}
              className={cn(
                "w-full px-3 py-3 text-left border-b border-[rgba(255,255,255,0.04)] hover:bg-[rgba(255,255,255,0.03)] transition-colors group flex items-start gap-2",
                activeConversation === conv.id && "bg-[rgba(255,255,255,0.05)]"
              )}
            >
              <MessageSquare className="w-3.5 h-3.5 text-[rgba(255,255,255,0.25)] flex-shrink-0 mt-0.5" />
              <div className="flex-1 min-w-0">
                <p className="text-xs text-white truncate">{conv.preview}</p>
                <p className="text-[10px] text-[rgba(255,255,255,0.3)] mt-0.5">
                  {formatRelativeTime(conv.updated_at)}
                </p>
              </div>
              <button
                onClick={(e) => handleDeleteConversation(conv.id, e)}
                className="opacity-0 group-hover:opacity-100 p-1 text-[rgba(255,255,255,0.25)] hover:text-red-400 transition-all flex-shrink-0"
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

      {/* Chat area — remaining width */}
      <div className="flex-1 flex flex-col min-w-0">
        <ChatInterface
          ref={chatRef}
          conversationId={activeConversation}
          department={department}
          onConversationCreated={handleConversationCreated}
          onDepartmentChange={setDepartment}
          onTaskConfirmed={handleTaskConfirmed}
        />
      </div>

      {/* Agent Live Panel — collapses to a 20px strip */}
      <AgentLivePanel
        open={panelOpen}
        onToggle={() => setPanelOpen(!panelOpen)}
        activeAgent={panelAgent}
        onAgentChange={setPanelAgent}
      />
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
