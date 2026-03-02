"use client";

import { Suspense, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { Department } from "@/lib/skills";
import ChatInterface from "@/components/ChatInterface";
import { AgentLivePanel, AgentId } from "@/components/AgentLivePanel";

function ChatPageInner() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const [panelOpen, setPanelOpen] = useState(false);
  const [panelAgent, setPanelAgent] = useState<AgentId | null>(null);

  const activeConversation = searchParams.get("conv");
  const department = (searchParams.get("department") as Department) || "sales";

  function handleConversationCreated(id: string) {
    router.push(`/dashboard/chat?conv=${id}&department=${department}`);
    window.dispatchEvent(new CustomEvent("ultronConvsUpdated"));
  }

  function handleDepartmentChange(dept: Department) {
    const conv = searchParams.get("conv");
    router.push(
      `/dashboard/chat${conv ? `?conv=${conv}&department=${dept}` : `?department=${dept}`}`
    );
  }

  function handleTaskConfirmed(agentName: string) {
    const agentLower = agentName.toLowerCase() as AgentId;
    setPanelAgent(agentLower);
    setPanelOpen(true);
  }

  return (
    <div className="flex h-full overflow-hidden">
      {/* Chat area — full width */}
      <div className="flex-1 flex flex-col min-w-0">
        <ChatInterface
          conversationId={activeConversation}
          department={department}
          onConversationCreated={handleConversationCreated}
          onDepartmentChange={handleDepartmentChange}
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
