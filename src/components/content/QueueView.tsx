"use client";

import { useMemo } from "react";
import { SocialPost } from "@/lib/supabase";
import { cn } from "@/lib/utils";
import { PlatformIcon } from "./PlatformIcon";
import {
  Clock,
  CheckCircle2,
  XCircle,
  Send,
  FileText,
  AlertTriangle,
  ArrowRight,
} from "lucide-react";

type Props = {
  posts: SocialPost[];
  onViewPost: (post: SocialPost) => void;
};

function formatTime(dateStr: string) {
  const d = new Date(dateStr);
  return d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
}

function formatDayHeader(dateStr: string) {
  const d = new Date(dateStr);
  const today = new Date();
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);

  if (d.toDateString() === today.toDateString()) return "Today";
  if (d.toDateString() === tomorrow.toDateString()) return "Tomorrow";
  return d.toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" });
}

const STATUS_ICON: Record<string, { icon: typeof Clock; color: string }> = {
  draft: { icon: FileText, color: "text-white/60 border-white/10" },
  scheduled: { icon: Clock, color: "text-blue-400 border-blue-500/30" },
  publishing: { icon: Send, color: "text-yellow-400 border-yellow-500/30" },
  published: { icon: CheckCircle2, color: "text-emerald-400 border-emerald-500/30" },
  failed: { icon: AlertTriangle, color: "text-red-400 border-red-500/30" },
  cancelled: { icon: XCircle, color: "text-white/50 border-white/5" },
};

export default function QueueView({ posts, onViewPost }: Props) {
  // Creative Bank: show ALL posts — drafts, scheduled, published, and Ultron-created
  const grouped = useMemo(() => {
    const sorted = [...posts]
      .filter((p) => p.status === "scheduled" || p.status === "publishing" || p.status === "published" || p.status === "failed" || p.status === "draft")
      .sort((a, b) => {
        const dateA = a.scheduled_at || a.created_at;
        const dateB = b.scheduled_at || b.created_at;
        return dateB.localeCompare(dateA); // newest first
      });

    const groups: { date: string; posts: SocialPost[] }[] = [];
    sorted.forEach((post) => {
      const date = new Date(post.scheduled_at || post.created_at).toDateString();
      const existing = groups.find((g) => g.date === date);
      if (existing) {
        existing.posts.push(post);
      } else {
        groups.push({ date, posts: [post] });
      }
    });
    return groups;
  }, [posts]);

  const drafts = posts.filter((p) => p.status === "draft");

  if (grouped.length === 0 && drafts.length === 0) {
    return (
      <div className="border border-[rgba(255,255,255,0.08)] rounded-xl p-12 text-center">
        <Clock className="w-8 h-8 text-[rgba(255,255,255,0.15)] mx-auto mb-3" />
        <h3 className="text-sm font-heading font-semibold text-white mb-1">Creative Bank is empty</h3>
        <p className="text-[rgba(255,255,255,0.85)] text-xs">Ask Ultron to create content or compose posts manually</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Timeline */}
      {grouped.map((group) => (
        <div key={group.date}>
          <h3 className="text-xs text-[rgba(255,255,255,0.85)] uppercase tracking-wider font-heading font-semibold mb-3 flex items-center gap-2">
            <span className="w-1.5 h-1.5 rounded-full bg-blue-400" />
            {formatDayHeader(group.posts[0].scheduled_at || group.posts[0].created_at)}
          </h3>
          <div className="space-y-2 pl-4 border-l border-[rgba(255,255,255,0.06)]">
            {group.posts.map((post) => {
              const statusInfo = STATUS_ICON[post.status] || STATUS_ICON.draft;
              const Icon = statusInfo.icon;
              return (
                <button
                  key={post.id}
                  onClick={() => onViewPost(post)}
                  className="w-full flex items-center gap-3 p-3 rounded-xl border border-[rgba(255,255,255,0.06)] bg-[#0A0A0A] hover:border-[rgba(255,255,255,0.12)] transition-all text-left group"
                >
                  <div className={cn("p-1.5 rounded-lg border", statusInfo.color)}>
                    <Icon className="w-3.5 h-3.5" />
                  </div>

                  <div className="flex-1 min-w-0">
                    <p className="text-sm text-white truncate">
                      {post.plain_text?.slice(0, 60) || post.title || "Untitled"}
                    </p>
                    <div className="flex items-center gap-2 mt-1">
                      {post.platforms.map((p) => (
                        <PlatformIcon key={p} provider={p} size="xs" />
                      ))}
                      {post.tags.length > 0 && (
                        <span className="text-[10px] text-white/60">
                          {post.tags.length} tag{post.tags.length !== 1 ? "s" : ""}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <p className="text-xs text-white/80 font-medium tabular-nums">
                      {post.scheduled_at ? formatTime(post.scheduled_at) : "-"}
                    </p>
                  </div>

                  <ArrowRight className="w-3.5 h-3.5 text-white/10 group-hover:text-white/30 transition-colors shrink-0" />
                </button>
              );
            })}
          </div>
        </div>
      ))}

      {/* Drafts section */}
      {drafts.length > 0 && (
        <div>
          <h3 className="text-xs text-[rgba(255,255,255,0.85)] uppercase tracking-wider font-heading font-semibold mb-3 flex items-center gap-2">
            <span className="w-1.5 h-1.5 rounded-full bg-white/20" />
            Drafts ({drafts.length})
          </h3>
          <div className="space-y-2 pl-4 border-l border-[rgba(255,255,255,0.04)]">
            {drafts.map((post) => (
              <button
                key={post.id}
                onClick={() => onViewPost(post)}
                className="w-full flex items-center gap-3 p-3 rounded-xl border border-[rgba(255,255,255,0.04)] bg-white/[0.01] hover:border-[rgba(255,255,255,0.08)] transition-all text-left group"
              >
                <div className="p-1.5 rounded-lg border border-white/5 text-white/20">
                  <FileText className="w-3.5 h-3.5" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm text-white/80 truncate">
                    {post.plain_text?.slice(0, 60) || post.title || "Untitled"}
                  </p>
                  <div className="flex items-center gap-2 mt-1">
                    {post.platforms.map((p) => (
                      <PlatformIcon key={p} provider={p} size="xs" />
                    ))}
                    {post.platforms.length === 0 && (
                      <span className="text-[10px] text-[rgba(255,255,255,0.60)]">No platform</span>
                    )}
                  </div>
                </div>
                <ArrowRight className="w-3.5 h-3.5 text-white/10 group-hover:text-white/20 transition-colors shrink-0" />
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
