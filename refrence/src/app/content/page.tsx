"use client";

import { useQuery, useMutation } from "convex/react";
import { api } from "../../../convex/_generated/api";
import { Header } from "@/components/Header";
import { useState } from "react";
import type { Id } from "../../../convex/_generated/dataModel";

type Status = "pending" | "reviewed" | "used" | "rejected";
type Category = "marketing" | "code" | "spec" | "email" | "social" | "other";

interface ContentDrop {
  _id: Id<"content_drops">;
  title: string;
  description: string;
  category: Category;
  files: { name: string; content: string; mimeType: string; size: number }[];
  status: Status;
  createdBy: string;
  createdAt: number;
  notes?: string;
}

const statusColors: Record<Status, string> = {
  pending: "bg-yellow-500/20 text-yellow-500 border-yellow-500/30",
  reviewed: "bg-blue-500/20 text-blue-500 border-blue-500/30",
  used: "bg-emerald-500/20 text-emerald-500 border-emerald-500/30",
  rejected: "bg-red-500/20 text-red-500 border-red-500/30",
};

const categoryColors: Record<Category, string> = {
  marketing: "bg-purple-500/20 text-purple-400",
  code: "bg-cyan-500/20 text-cyan-400",
  spec: "bg-orange-500/20 text-orange-400",
  email: "bg-pink-500/20 text-pink-400",
  social: "bg-indigo-500/20 text-indigo-400",
  other: "bg-gray-500/20 text-gray-400",
};

function formatTime(timestamp: number): string {
  const date = new Date(timestamp);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMins / 60);
  const diffDays = Math.floor(diffHours / 24);

  if (diffMins < 60) return `${diffMins}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  if (diffDays < 7) return `${diffDays}d ago`;
  return date.toLocaleDateString();
}

function ContentCard({ drop, onStatusChange }: { drop: ContentDrop; onStatusChange: (id: Id<"content_drops">, status: Status) => void }) {
  const [expanded, setExpanded] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);

  const copyToClipboard = async (text: string, label: string) => {
    await navigator.clipboard.writeText(text);
    setCopied(label);
    setTimeout(() => setCopied(null), 2000);
  };

  return (
    <div className="bg-[#111111] border border-[#1e1e1e] rounded-lg overflow-hidden">
      {/* Header */}
      <div 
        className="px-4 py-3 flex items-center justify-between cursor-pointer hover:bg-[#1a1a1a] transition-colors"
        onClick={() => setExpanded(!expanded)}
      >
        <div className="flex items-center gap-3 min-w-0">
          <span className={`px-2 py-0.5 rounded text-[10px] font-mono uppercase ${categoryColors[drop.category]}`}>
            {drop.category}
          </span>
          <h3 className="font-medium text-white truncate">{drop.title}</h3>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <span className="text-xs text-[#525252]">{drop.createdBy}</span>
          <span className="text-xs text-[#3a3a3a]">{formatTime(drop.createdAt)}</span>
          <span className={`px-2 py-0.5 rounded text-[10px] font-mono uppercase border ${statusColors[drop.status]}`}>
            {drop.status}
          </span>
          <svg 
            className={`w-4 h-4 text-[#525252] transition-transform ${expanded ? 'rotate-180' : ''}`}
            fill="none" 
            stroke="currentColor" 
            viewBox="0 0 24 24"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
          </svg>
        </div>
      </div>

      {/* Expanded Content */}
      {expanded && (
        <div className="border-t border-[#1e1e1e] px-4 py-4 space-y-4">
          {/* Description */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs text-[#525252] uppercase tracking-wider">Description</span>
              <button
                onClick={() => copyToClipboard(drop.description, 'description')}
                className="text-xs text-emerald-500 hover:text-emerald-400"
              >
                {copied === 'description' ? '✓ Copied' : 'Copy'}
              </button>
            </div>
            <p className="text-sm text-[#e5e5e5] whitespace-pre-wrap">{drop.description}</p>
          </div>

          {/* Files */}
          {drop.files.length > 0 && (
            <div>
              <span className="text-xs text-[#525252] uppercase tracking-wider mb-2 block">Files</span>
              <div className="space-y-2">
                {drop.files.map((file, i) => (
                  <div key={i} className="bg-[#0a0a0a] rounded border border-[#1e1e1e] overflow-hidden">
                    <div className="flex items-center justify-between px-3 py-2 border-b border-[#1e1e1e]">
                      <span className="text-xs text-[#737373] font-mono">{file.name}</span>
                      <button
                        onClick={() => copyToClipboard(file.content, file.name)}
                        className="text-xs text-emerald-500 hover:text-emerald-400"
                      >
                        {copied === file.name ? '✓ Copied' : 'Copy'}
                      </button>
                    </div>
                    <pre className="p-3 text-xs text-[#e5e5e5] overflow-x-auto max-h-64 overflow-y-auto">
                      {file.content}
                    </pre>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Notes */}
          {drop.notes && (
            <div>
              <span className="text-xs text-[#525252] uppercase tracking-wider mb-2 block">Notes</span>
              <p className="text-sm text-[#a3a3a3] italic">{drop.notes}</p>
            </div>
          )}

          {/* Actions */}
          <div className="flex items-center gap-2 pt-2 border-t border-[#1e1e1e]">
            <span className="text-xs text-[#525252] mr-2">Set status:</span>
            {(["pending", "reviewed", "used", "rejected"] as Status[]).map((status) => (
              <button
                key={status}
                onClick={() => onStatusChange(drop._id, status)}
                className={`px-3 py-1 rounded text-xs font-mono uppercase border transition-colors ${
                  drop.status === status
                    ? statusColors[status]
                    : "border-[#2a2a2a] text-[#525252] hover:border-[#3a3a3a] hover:text-[#737373]"
                }`}
              >
                {status}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export default function ContentPage() {
  const [filterStatus, setFilterStatus] = useState<Status | "all">("all");
  const drops = useQuery(api.contentDrops.list) as ContentDrop[] | undefined;
  const updateStatus = useMutation(api.contentDrops.updateStatus);
  const agents = useQuery(api.agents.list);

  const filteredDrops = drops?.filter(
    (drop) => filterStatus === "all" || drop.status === filterStatus
  );

  const handleStatusChange = async (id: Id<"content_drops">, status: Status) => {
    await updateStatus({ id, status });
  };

  if (!drops || !agents) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <div className="text-emerald-500 font-mono text-lg mb-2">LOADING...</div>
          <div className="w-48 h-1 bg-[#1e1e1e] rounded overflow-hidden">
            <div className="h-full bg-emerald-500 rounded animate-pulse" style={{ width: "60%" }} />
          </div>
        </div>
      </div>
    );
  }

  const pendingCount = drops.filter((d) => d.status === "pending").length;

  return (
    <div className="min-h-screen flex flex-col">
      <Header 
        agentCount={agents.length} 
        activeCount={agents.filter((a) => a.status === "active").length} 
      />

      <div className="flex-1 p-4 space-y-4">
        {/* Page Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-mono text-white">Content Drops</h1>
            <p className="text-sm text-[#525252]">
              {pendingCount > 0 
                ? `${pendingCount} item${pendingCount > 1 ? 's' : ''} pending review`
                : 'No pending items'
              }
            </p>
          </div>

          {/* Filter */}
          <div className="flex items-center gap-2">
            <span className="text-xs text-[#525252]">Filter:</span>
            {(["all", "pending", "reviewed", "used", "rejected"] as const).map((status) => (
              <button
                key={status}
                onClick={() => setFilterStatus(status)}
                className={`px-3 py-1 rounded text-xs font-mono uppercase transition-colors ${
                  filterStatus === status
                    ? "bg-emerald-500/20 text-emerald-500 border border-emerald-500/30"
                    : "text-[#525252] hover:text-white border border-transparent"
                }`}
              >
                {status}
              </button>
            ))}
          </div>
        </div>

        {/* Content List */}
        <div className="space-y-3">
          {filteredDrops && filteredDrops.length > 0 ? (
            filteredDrops.map((drop) => (
              <ContentCard 
                key={drop._id} 
                drop={drop} 
                onStatusChange={handleStatusChange}
              />
            ))
          ) : (
            <div className="text-center py-16 text-[#3a3a3a]">
              <div className="text-4xl mb-4">📭</div>
              <div className="font-mono text-sm">
                {filterStatus === "all" 
                  ? "No content drops yet" 
                  : `No ${filterStatus} content drops`
                }
              </div>
              <p className="text-xs mt-2">
                Agents will drop content here for your review
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
