"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { Agent } from "@/lib/supabase";
import AgentCard from "@/components/AgentCard";
import {
  Bot,
  ArrowRight,
  MessageSquare,
  Plus,
} from "lucide-react";

export default function AgentsPage() {
  const [agents, setAgents] = useState<Agent[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchAgents() {
      const { data } = await supabase
        .from("agents")
        .select("*")
        .order("created_at", { ascending: false });

      if (data) setAgents(data);
      setLoading(false);
    }
    fetchAgents();
  }, []);

  if (loading) {
    return (
      <div className="p-6 lg:p-8">
        <div className="animate-pulse space-y-4">
          <div className="h-8 bg-surface rounded w-32" />
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {[...Array(6)].map((_, i) => (
              <div key={i} className="h-48 bg-surface rounded-xl" />
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 lg:p-8 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-heading font-bold text-text-primary">Agents</h1>
          <p className="text-text-secondary text-sm mt-1">
            Your AI agent registry powered by Clone Army
          </p>
        </div>
        {agents.length > 0 && (
          <Link
            href="/dashboard/chat?department=builds"
            className="btn-primary flex items-center gap-2 text-sm"
          >
            <Plus className="w-4 h-4" />
            Deploy Agent
          </Link>
        )}
      </div>

      {agents.length === 0 ? (
        <div className="glass-card rounded-xl p-12 text-center">
          <Bot className="w-12 h-12 text-text-tertiary mx-auto mb-4" />
          <h2 className="text-lg font-heading font-semibold text-text-primary mb-2">
            No agents deployed
          </h2>
          <p className="text-text-secondary text-sm max-w-md mx-auto mb-6">
            Ask Ultron to deploy your first AI agent. SDRs, content managers, researchers, and more.
          </p>
          <Link
            href="/dashboard/chat?department=builds"
            className="btn-primary inline-flex items-center gap-2 text-sm"
          >
            <MessageSquare className="w-4 h-4" />
            Deploy your first agent
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {agents.map((agent) => (
            <AgentCard key={agent.id} agent={agent} />
          ))}
        </div>
      )}
    </div>
  );
}
