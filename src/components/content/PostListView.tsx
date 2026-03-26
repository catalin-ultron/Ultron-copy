"use client";

import { SocialPost } from "@/lib/supabase";
import { cn, formatDate } from "@/lib/utils";
import { PlatformBadge } from "./PlatformIcon";
import {
  FileText,
  Clock,
  CheckCircle2,
  XCircle,
  Send,
  MoreHorizontal,
  Eye,
  Pencil,
  Trash2,
  BarChart3,
} from "lucide-react";
import { useState } from "react";

type Props = {
  posts: SocialPost[];
  onViewPost: (post: SocialPost) => void;
  onDeletePost: (id: string) => void;
};

const STATUS_CONFIG: Record<string, { icon: typeof Clock; label: string; className: string }> = {
  draft: { icon: FileText, label: "Draft", className: "text-white/50 bg-white/5" },
  scheduled: { icon: Clock, label: "Scheduled", className: "text-blue-400 bg-blue-500/10" },
  publishing: { icon: Send, label: "Publishing", className: "text-yellow-400 bg-yellow-500/10" },
  published: { icon: CheckCircle2, label: "Published", className: "text-emerald-400 bg-emerald-500/10" },
  failed: { icon: XCircle, label: "Failed", className: "text-red-400 bg-red-500/10" },
  cancelled: { icon: XCircle, label: "Cancelled", className: "text-white/30 bg-white/5" },
};

export default function PostListView({ posts, onViewPost, onDeletePost }: Props) {
  const [menuOpen, setMenuOpen] = useState<string | null>(null);

  if (posts.length === 0) {
    return (
      <div className="border border-[rgba(255,255,255,0.08)] rounded-xl p-12 text-center">
        <FileText className="w-8 h-8 text-[rgba(255,255,255,0.15)] mx-auto mb-3" />
        <h3 className="text-sm font-heading font-semibold text-white mb-1">No posts yet</h3>
        <p className="text-[rgba(255,255,255,0.55)] text-xs">Create your first post to get started</p>
      </div>
    );
  }

  return (
    <div className="border border-[rgba(255,255,255,0.08)] rounded-xl overflow-hidden">
      <table className="w-full">
        <thead>
          <tr className="border-b border-[rgba(255,255,255,0.06)]">
            <th className="text-left px-4 py-3 text-[10px] font-heading font-bold uppercase tracking-wider text-[rgba(255,255,255,0.45)]">
              Content
            </th>
            <th className="text-left px-4 py-3 text-[10px] font-heading font-bold uppercase tracking-wider text-[rgba(255,255,255,0.45)]">
              Platforms
            </th>
            <th className="text-left px-4 py-3 text-[10px] font-heading font-bold uppercase tracking-wider text-[rgba(255,255,255,0.45)]">
              Status
            </th>
            <th className="text-left px-4 py-3 text-[10px] font-heading font-bold uppercase tracking-wider text-[rgba(255,255,255,0.45)]">
              Scheduled
            </th>
            <th className="w-10" />
          </tr>
        </thead>
        <tbody className="divide-y divide-[rgba(255,255,255,0.04)]">
          {posts.map((post) => {
            const status = STATUS_CONFIG[post.status] || STATUS_CONFIG.draft;
            const StatusIcon = status.icon;
            return (
              <tr
                key={post.id}
                className="hover:bg-white/[0.02] transition-colors cursor-pointer"
                onClick={() => onViewPost(post)}
              >
                <td className="px-4 py-3">
                  <p className="text-sm text-white truncate max-w-[300px]">
                    {post.plain_text?.slice(0, 80) || post.title || "Untitled"}
                  </p>
                  {post.tags.length > 0 && (
                    <div className="flex items-center gap-1 mt-1">
                      {post.tags.slice(0, 3).map((t) => (
                        <span key={t} className="text-[10px] text-white/30 bg-white/5 px-1.5 py-0.5 rounded">
                          #{t}
                        </span>
                      ))}
                    </div>
                  )}
                </td>
                <td className="px-4 py-3">
                  <div className="flex items-center gap-1">
                    {post.platforms.map((p) => (
                      <PlatformBadge key={p} provider={p} />
                    ))}
                    {post.platforms.length === 0 && (
                      <span className="text-[11px] text-white/20">No platforms</span>
                    )}
                  </div>
                </td>
                <td className="px-4 py-3">
                  <span
                    className={cn(
                      "inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-medium",
                      status.className,
                    )}
                  >
                    <StatusIcon className="w-3 h-3" />
                    {status.label}
                  </span>
                </td>
                <td className="px-4 py-3 text-xs text-white/50">
                  {post.scheduled_at ? formatDate(post.scheduled_at) : "-"}
                </td>
                <td className="px-2 py-3 relative">
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      setMenuOpen(menuOpen === post.id ? null : post.id);
                    }}
                    className="p-1 rounded hover:bg-white/5 text-white/30 hover:text-white/60"
                  >
                    <MoreHorizontal className="w-4 h-4" />
                  </button>
                  {menuOpen === post.id && (
                    <div className="absolute right-2 top-10 z-20 w-36 py-1 rounded-lg border border-[rgba(255,255,255,0.08)] bg-[#141414] shadow-xl">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onViewPost(post);
                          setMenuOpen(null);
                        }}
                        className="flex items-center gap-2 w-full px-3 py-1.5 text-xs text-white/60 hover:text-white hover:bg-white/5"
                      >
                        <Eye className="w-3.5 h-3.5" /> View
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeletePost(post.id);
                          setMenuOpen(null);
                        }}
                        className="flex items-center gap-2 w-full px-3 py-1.5 text-xs text-red-400/70 hover:text-red-400 hover:bg-white/5"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Delete
                      </button>
                    </div>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
