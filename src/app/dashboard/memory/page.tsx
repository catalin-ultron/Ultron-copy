"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import type { Agent } from "@/lib/supabase";
import { getAgentIcon } from "@/components/mission-control/AgentManager";
import { formatRelativeTime } from "@/lib/utils";
import MarkdownContent from "@/components/MarkdownContent";
import {
  Search,
  Trash2,
  Tag,
  Clock,
  Loader2,
  Filter,
  Database,
  ChevronDown,
  ChevronUp,
  Bookmark,
} from "lucide-react";

interface Memory {
  id: string;
  agent: string;
  text: string;
  tags: string[];
  metadata: Record<string, unknown>;
  created_at: string;
  similarity?: number;
}

export default function MemoryPage() {
  const [memories, setMemories] = useState<Memory[]>([]);
  const [agents, setAgents] = useState<Agent[]>([]);
  const [loading, setLoading] = useState(true);
  const [searching, setSearching] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [filterAgent, setFilterAgent] = useState<string>("all");
  const [filterTag, setFilterTag] = useState<string>("all");
  const [mode, setMode] = useState<"recent" | "search">("recent");
  const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  useEffect(() => {
    loadData();
  }, []);

  async function loadData() {
    setLoading(true);
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) { setLoading(false); return; }

    const [agentsRes] = await Promise.all([
      supabase.from("agents").select("*").eq("user_id", session.user.id),
    ]);
    setAgents(agentsRes.data || []);

    // Load recent memories via API
    try {
      const res = await fetch("/api/memory/browse", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "recent", days: 30, limit: 100 }),
      });
      if (res.ok) {
        const data = await res.json();
        setMemories(data.memories || []);
      }
    } catch {
      // Memory table might not exist yet
    }
    setLoading(false);
  }

  async function handleSearch() {
    if (!searchQuery.trim()) return;
    setSearching(true);
    setMode("search");
    try {
      const res = await fetch("/api/memory/browse", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "search",
          query: searchQuery,
          agent: filterAgent !== "all" ? filterAgent : undefined,
          limit: 50,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        setMemories(data.memories || []);
      }
    } catch {
      // Silently handle
    }
    setSearching(false);
  }

  async function handleDelete(id: string) {
    if (deleteConfirm !== id) {
      setDeleteConfirm(id);
      setTimeout(() => setDeleteConfirm(null), 3000);
      return;
    }
    try {
      await fetch("/api/memory/browse", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "delete", id }),
      });
      setMemories((prev) => prev.filter((m) => m.id !== id));
    } catch {
      // Silently handle
    }
    setDeleteConfirm(null);
  }

  // Unique tags from all memories
  const allTags = Array.from(new Set(memories.flatMap((m) => m.tags || []))).sort();

  // Filter
  const filtered = memories.filter((m) => {
    if (filterAgent !== "all" && m.agent !== filterAgent) return false;
    if (filterTag !== "all" && !(m.tags || []).includes(filterTag)) return false;
    return true;
  });

  if (loading) {
    return (
      <div className="p-6 lg:p-8">
        <div className="animate-pulse space-y-6">
          <div className="h-8 bg-[rgba(255,255,255,0.04)] rounded w-48" />
          <div className="h-12 bg-[rgba(255,255,255,0.04)] rounded-xl" />
          <div className="space-y-3">
            {[...Array(5)].map((_, i) => <div key={i} className="h-20 bg-[rgba(255,255,255,0.04)] rounded-xl" />)}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 lg:p-8 space-y-6">
      <div>
        <h1 className="text-2xl font-heading font-bold text-white">Memory</h1>
        <p className="text-[rgba(255,255,255,0.55)] text-sm mt-1">
          Browse and search agent memories — semantic vector store
        </p>
      </div>

      {/* Search Bar */}
      <div className="flex gap-3">
        <div className="flex-1 relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[rgba(255,255,255,0.3)]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleSearch()}
            placeholder="Search memories semantically..."
            className="w-full pl-10 pr-4 py-2.5 bg-[rgba(255,255,255,0.04)] border border-[rgba(255,255,255,0.08)] rounded-xl text-sm text-white placeholder-[rgba(255,255,255,0.25)] focus:outline-none focus:border-[rgba(218,78,36,0.4)]"
          />
        </div>
        <button
          onClick={handleSearch}
          disabled={searching || !searchQuery.trim()}
          className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#DA4E24] text-white text-sm font-medium hover:bg-[#E8622C] transition-all disabled:opacity-50"
        >
          {searching ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
          Search
        </button>
        {mode === "search" && (
          <button
            onClick={() => { setMode("recent"); loadData(); }}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[rgba(255,255,255,0.08)] text-xs text-[rgba(255,255,255,0.5)] hover:text-white transition-colors"
          >
            <Clock className="w-3.5 h-3.5" />
            Recent
          </button>
        )}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2">
          <Filter className="w-3.5 h-3.5 text-[rgba(255,255,255,0.3)]" />
          <span className="text-[10px] text-[rgba(255,255,255,0.5)] font-heading uppercase">Agent:</span>
          <div className="flex gap-1">
            <button
              onClick={() => setFilterAgent("all")}
              className={`px-2 py-1 rounded text-[10px] font-heading transition-colors ${
                filterAgent === "all"
                  ? "bg-[rgba(218,78,36,0.15)] text-[#DA4E24] border border-[rgba(218,78,36,0.3)]"
                  : "text-[rgba(255,255,255,0.55)] border border-[rgba(255,255,255,0.06)] hover:text-white"
              }`}
            >
              All
            </button>
            {(() => {
              // Merge agent names from agents table + unique agents found in memories
              const agentNames = new Set(agents.map(a => a.name));
              memories.forEach(m => { if (m.agent) agentNames.add(m.agent); });
              return Array.from(agentNames).sort().map((name) => (
                <button
                  key={name}
                  onClick={() => setFilterAgent(name)}
                  className={`px-2 py-1 rounded text-[10px] font-heading transition-colors ${
                    filterAgent === name
                      ? "bg-[rgba(218,78,36,0.15)] text-[#DA4E24] border border-[rgba(218,78,36,0.3)]"
                      : "text-[rgba(255,255,255,0.55)] border border-[rgba(255,255,255,0.06)] hover:text-white"
                  }`}
                >
                  {name}
                </button>
              ));
            })()}
          </div>
        </div>

        {allTags.length > 0 && (
          <div className="flex items-center gap-2">
            <Tag className="w-3.5 h-3.5 text-[rgba(255,255,255,0.3)]" />
            <span className="text-[10px] text-[rgba(255,255,255,0.5)] font-heading uppercase">Tag:</span>
            <div className="flex gap-1 flex-wrap">
              <button
                onClick={() => setFilterTag("all")}
                className={`px-2 py-1 rounded text-[10px] font-heading transition-colors ${
                  filterTag === "all"
                    ? "bg-[rgba(218,78,36,0.15)] text-[#DA4E24] border border-[rgba(218,78,36,0.3)]"
                    : "text-[rgba(255,255,255,0.55)] border border-[rgba(255,255,255,0.06)] hover:text-white"
                }`}
              >
                All
              </button>
              {allTags.slice(0, 10).map((tag) => (
                <button
                  key={tag}
                  onClick={() => setFilterTag(tag)}
                  className={`px-2 py-1 rounded text-[10px] font-heading transition-colors ${
                    filterTag === tag
                      ? "bg-[rgba(218,78,36,0.15)] text-[#DA4E24] border border-[rgba(218,78,36,0.3)]"
                      : "text-[rgba(255,255,255,0.55)] border border-[rgba(255,255,255,0.06)] hover:text-white"
                  }`}
                >
                  {tag}
                </button>
              ))}
            </div>
          </div>
        )}

        <span className="text-[10px] text-[rgba(255,255,255,0.45)] ml-auto">
          {filtered.length} memories
        </span>
      </div>

      {/* Memories List */}
      <div className="space-y-2">
        {filtered.map((memory) => {
          const isPinned = (memory.tags || []).includes("pinned");
          const isExpanded = expandedId === memory.id;
          const isLong = memory.text.length > 200;

          return (
            <div
              key={memory.id}
              className="border border-[rgba(255,255,255,0.06)] rounded-xl bg-[rgba(255,255,255,0.02)] hover:bg-[rgba(255,255,255,0.03)] transition-colors overflow-hidden"
            >
              {/* Header row */}
              <div className="flex items-center gap-2 px-4 pt-3 pb-1">
                {isPinned ? (
                  <Bookmark className="w-3.5 h-3.5 text-[#DA4E24] fill-current shrink-0" />
                ) : (
                  <Database className="w-3.5 h-3.5 text-[rgba(255,255,255,0.25)] shrink-0" />
                )}
                <span className="text-[11px] font-heading text-[#DA4E24]">{memory.agent}</span>
                <span className="text-[10px] text-[rgba(255,255,255,0.3)]">
                  {formatRelativeTime(memory.created_at)}
                </span>
                {memory.similarity !== undefined && (
                  <span className="text-[10px] font-heading text-[#34C759] bg-[rgba(52,199,89,0.1)] px-1.5 py-0.5 rounded">
                    {(memory.similarity * 100).toFixed(0)}%
                  </span>
                )}
                <div className="flex-1" />
                {(memory.tags || []).length > 0 && (
                  <div className="flex gap-1">
                    {memory.tags.map((tag) => (
                      <span
                        key={tag}
                        className="text-[9px] px-1.5 py-0.5 rounded bg-[rgba(255,255,255,0.04)] border border-[rgba(255,255,255,0.06)] text-[rgba(255,255,255,0.4)]"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                )}
                <button
                  onClick={(e) => { e.stopPropagation(); handleDelete(memory.id); }}
                  className={`p-1 rounded transition-colors shrink-0 ${
                    deleteConfirm === memory.id
                      ? "text-[#FF453A] bg-[rgba(255,69,58,0.1)]"
                      : "text-[rgba(255,255,255,0.12)] hover:text-[rgba(255,255,255,0.4)]"
                  }`}
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>

              {/* Content — truncated by default, expandable */}
              <div className="px-4 pb-3">
                {isExpanded ? (
                  <div className="text-[12px] text-[rgba(255,255,255,0.6)] leading-relaxed prose-sm">
                    <MarkdownContent content={memory.text} />
                  </div>
                ) : (
                  <button
                    onClick={() => setExpandedId(memory.id)}
                    className="w-full text-left"
                  >
                    <p className="text-[12px] text-[rgba(255,255,255,0.6)] leading-relaxed line-clamp-3">
                      {memory.text.replace(/[#*_~`>|[\]-]/g, "").replace(/\n{2,}/g, " ").slice(0, 300)}
                    </p>
                  </button>
                )}
                {isLong && (
                  <button
                    onClick={() => setExpandedId(isExpanded ? null : memory.id)}
                    className="inline-flex items-center gap-0.5 mt-1 text-[10px] text-[rgba(255,255,255,0.3)] hover:text-[rgba(255,255,255,0.5)]"
                  >
                    {isExpanded ? <><ChevronUp className="w-3 h-3" /> Show less</> : <><ChevronDown className="w-3 h-3" /> Show more</>}
                  </button>
                )}
              </div>
            </div>
          );
        })}

        {filtered.length === 0 && (
          <div className="border border-[rgba(255,255,255,0.08)] rounded-xl p-12 text-center">
            <Database className="w-8 h-8 text-[rgba(255,255,255,0.15)] mx-auto mb-3" />
            <p className="text-sm text-[rgba(255,255,255,0.5)]">
              {mode === "search" ? "No memories matched your search" : "No memories stored yet"}
            </p>
            <p className="text-xs text-[rgba(255,255,255,0.35)] mt-1">
              Agents store memories automatically as they work
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
