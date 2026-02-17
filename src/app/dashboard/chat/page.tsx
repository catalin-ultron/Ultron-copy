"use client";

import { Suspense, useState, useEffect, useCallback } from "react";
import { useSearchParams } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { Department } from "@/lib/skills";
import { Conversation } from "@/lib/supabase";
import ChatInterface from "@/components/ChatInterface";
import SkillSelector from "@/components/SkillSelector";
import { cn, formatRelativeTime } from "@/lib/utils";
import { Plus, MessageSquare, Trash2 } from "lucide-react";

function ChatPageInner() {
  const searchParams = useSearchParams();
  const [department, setDepartment] = useState<Department>(
    (searchParams.get("department") as Department) || "creates"
  );
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConversation, setActiveConversation] = useState<string | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [userPlan, setUserPlan] = useState("free");

  const loadConversations = useCallback(async () => {
    const { data } = await supabase
      .from("conversations")
      .select("*")
      .order("updated_at", { ascending: false });

    if (data) {
      setConversations(data);
    }
  }, []);

  useEffect(() => {
    async function loadPlan() {
      const { data: { session } } = await supabase.auth.getSession();
      if (session?.user) {
        const { data: profile } = await supabase
          .from("profiles")
          .select("plan")
          .eq("id", session.user.id)
          .single();
        if (profile?.plan) setUserPlan(profile.plan);
      }
    }
    loadPlan();
  }, []);

  useEffect(() => {
    loadConversations();
  }, [loadConversations]);

  function handleNewConversation() {
    setActiveConversation(null);
  }

  function handleConversationCreated(id: string) {
    setActiveConversation(id);
    loadConversations();
  }

  async function handleDeleteConversation(id: string, e: React.MouseEvent) {
    e.stopPropagation();
    await supabase.from("conversations").delete().eq("id", id);
    if (activeConversation === id) {
      setActiveConversation(null);
    }
    loadConversations();
  }

  const departmentAccents: Record<Department, string> = {
    sales: "border-primary/30",
    creates: "border-secondary/30",
    builds: "border-success/30",
  };

  return (
    <div className="flex h-full">
      {/* Conversation sidebar */}
      <div
        className={cn(
          "border-r border-border bg-surface flex flex-col transition-all duration-300",
          sidebarOpen ? "w-72" : "w-0 overflow-hidden"
        )}
      >
        <div className="p-3 border-b border-border">
          <button
            onClick={handleNewConversation}
            className="btn-primary w-full flex items-center justify-center gap-2 text-sm py-2"
          >
            <Plus className="w-4 h-4" />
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
                "w-full px-3 py-3 text-left border-b border-border/50 hover:bg-surface-hover transition-colors group flex items-start gap-2",
                activeConversation === conv.id && "bg-surface-hover"
              )}
            >
              <MessageSquare className="w-4 h-4 text-text-tertiary flex-shrink-0 mt-0.5" />
              <div className="flex-1 min-w-0">
                <p className="text-sm text-text-primary truncate">
                  {conv.title || "New conversation"}
                </p>
                <p className="text-xs text-text-tertiary mt-0.5">
                  {formatRelativeTime(conv.updated_at)}
                </p>
              </div>
              <button
                onClick={(e) => handleDeleteConversation(conv.id, e)}
                className="opacity-0 group-hover:opacity-100 p-1 text-text-tertiary hover:text-danger transition-all"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </button>
          ))}
          {conversations.length === 0 && (
            <div className="p-4 text-center">
              <p className="text-sm text-text-tertiary">No conversations yet</p>
            </div>
          )}
        </div>
      </div>

      {/* Chat area */}
      <div className="flex-1 flex flex-col">
        {/* Top bar with skill selector */}
        <div className={cn("flex items-center justify-between px-4 py-3 border-b", departmentAccents[department])}>
          <div className="flex items-center gap-3">
            <button
              onClick={() => setSidebarOpen(!sidebarOpen)}
              className="btn-ghost p-1.5"
            >
              <MessageSquare className="w-4 h-4" />
            </button>
            <SkillSelector selected={department} onChange={setDepartment} userPlan={userPlan} />
          </div>
        </div>

        {/* Chat interface */}
        <ChatInterface
          conversationId={activeConversation}
          department={department}
          onConversationCreated={handleConversationCreated}
        />
      </div>
    </div>
  );
}

export default function ChatPage() {
  return (
    <Suspense
      fallback={
        <div className="flex items-center justify-center h-full">
          <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
        </div>
      }
    >
      <ChatPageInner />
    </Suspense>
  );
}
