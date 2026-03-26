"use client";

import { useState, useCallback } from "react";
import { SocialPost } from "@/lib/supabase";
import { cn, formatDate } from "@/lib/utils";
import { PlatformBadge, PlatformIcon } from "./PlatformIcon";
import {
  X,
  Save,
  Send,
  Trash2,
  Calendar,
  Clock,
  CheckCircle2,
  XCircle,
  FileText,
  Hash,
  Image,
  Copy,
  ExternalLink,
  RotateCcw,
} from "lucide-react";

type Props = {
  post: SocialPost;
  onClose: () => void;
  onUpdate: (id: string, updates: Partial<SocialPost>) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
};

const STATUS_ACTIONS: Record<string, { next: string; label: string; icon: typeof Send }[]> = {
  draft: [
    { next: "scheduled", label: "Schedule", icon: Calendar },
  ],
  scheduled: [
    { next: "draft", label: "Back to Draft", icon: RotateCcw },
    { next: "cancelled", label: "Cancel", icon: XCircle },
  ],
  published: [],
  failed: [
    { next: "scheduled", label: "Retry", icon: RotateCcw },
    { next: "draft", label: "Back to Draft", icon: RotateCcw },
  ],
  cancelled: [
    { next: "draft", label: "Reopen", icon: RotateCcw },
  ],
};

const STATUS_DISPLAY: Record<string, { label: string; className: string }> = {
  draft: { label: "Draft", className: "text-white/50 bg-white/5 border-white/10" },
  scheduled: { label: "Scheduled", className: "text-blue-400 bg-blue-500/10 border-blue-500/20" },
  publishing: { label: "Publishing...", className: "text-yellow-400 bg-yellow-500/10 border-yellow-500/20" },
  published: { label: "Published", className: "text-emerald-400 bg-emerald-500/10 border-emerald-500/20" },
  failed: { label: "Failed", className: "text-red-400 bg-red-500/10 border-red-500/20" },
  cancelled: { label: "Cancelled", className: "text-white/30 bg-white/5 border-white/5" },
};

export default function PostDetailPanel({ post, onClose, onUpdate, onDelete }: Props) {
  const [text, setText] = useState(post.plain_text || "");
  const [scheduledAt, setScheduledAt] = useState(
    post.scheduled_at ? new Date(post.scheduled_at).toISOString().slice(0, 16) : "",
  );
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);

  const status = STATUS_DISPLAY[post.status] || STATUS_DISPLAY.draft;
  const actions = STATUS_ACTIONS[post.status] || [];

  const handleSave = useCallback(async () => {
    setSaving(true);
    try {
      await onUpdate(post.id, {
        plain_text: text,
        scheduled_at: scheduledAt ? new Date(scheduledAt).toISOString() : null,
      });
      setDirty(false);
    } finally {
      setSaving(false);
    }
  }, [post.id, text, scheduledAt, onUpdate]);

  const handleStatusChange = useCallback(async (newStatus: string) => {
    setSaving(true);
    try {
      const updates: Partial<SocialPost> = { status: newStatus as SocialPost["status"] };
      if (newStatus === "scheduled" && !scheduledAt) {
        const tomorrow = new Date();
        tomorrow.setDate(tomorrow.getDate() + 1);
        tomorrow.setHours(10, 0, 0, 0);
        updates.scheduled_at = tomorrow.toISOString();
        setScheduledAt(tomorrow.toISOString().slice(0, 16));
      }
      await onUpdate(post.id, updates);
    } finally {
      setSaving(false);
    }
  }, [post.id, scheduledAt, onUpdate]);

  return (
    <div className="fixed inset-y-0 right-0 w-full max-w-lg z-50 flex">
      {/* Backdrop */}
      <div className="fixed inset-0 bg-black/50" onClick={onClose} />

      {/* Panel */}
      <div className="relative ml-auto w-full max-w-lg bg-[#0A0A0A] border-l border-[rgba(255,255,255,0.08)] flex flex-col h-full overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-[rgba(255,255,255,0.06)]">
          <div className="flex items-center gap-3">
            <h2 className="text-sm font-heading font-semibold text-white">Post Details</h2>
            <span
              className={cn(
                "px-2 py-0.5 rounded-full text-[10px] font-medium border",
                status.className,
              )}
            >
              {status.label}
            </span>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-white/5 text-white/40 hover:text-white/70 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Platforms */}
          <div>
            <label className="block text-[11px] text-[rgba(255,255,255,0.45)] uppercase tracking-wider font-heading font-semibold mb-2">
              Platforms
            </label>
            <div className="flex items-center gap-1.5 flex-wrap">
              {post.platforms.length > 0 ? (
                post.platforms.map((p) => <PlatformBadge key={p} provider={p} />)
              ) : (
                <span className="text-xs text-white/20">No platforms selected</span>
              )}
            </div>
          </div>

          {/* Text editor */}
          <div>
            <label className="block text-[11px] text-[rgba(255,255,255,0.45)] uppercase tracking-wider font-heading font-semibold mb-2">
              Content
            </label>
            <textarea
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                setDirty(true);
              }}
              rows={8}
              className="w-full bg-white/[0.03] border border-[rgba(255,255,255,0.08)] rounded-lg px-3 py-2.5 text-sm text-white placeholder:text-white/20 outline-none focus:border-[#DA4E24]/50 resize-none leading-relaxed"
            />
            <div className="flex items-center justify-between mt-1">
              <span className="text-[10px] text-white/20">{text.length} characters</span>
              <button
                onClick={() => navigator.clipboard.writeText(text)}
                className="flex items-center gap-1 text-[10px] text-white/20 hover:text-white/50 transition-colors"
              >
                <Copy className="w-3 h-3" /> Copy
              </button>
            </div>
          </div>

          {/* Schedule */}
          <div>
            <label className="block text-[11px] text-[rgba(255,255,255,0.45)] uppercase tracking-wider font-heading font-semibold mb-2">
              Schedule
            </label>
            <div className="flex items-center gap-2">
              <Calendar className="w-4 h-4 text-white/30" />
              <input
                type="datetime-local"
                value={scheduledAt}
                onChange={(e) => {
                  setScheduledAt(e.target.value);
                  setDirty(true);
                }}
                className="flex-1 bg-white/[0.03] border border-[rgba(255,255,255,0.08)] rounded-lg px-3 py-2 text-sm text-white outline-none focus:border-[#DA4E24]/50 [color-scheme:dark]"
              />
            </div>
          </div>

          {/* Tags */}
          {post.tags.length > 0 && (
            <div>
              <label className="block text-[11px] text-[rgba(255,255,255,0.45)] uppercase tracking-wider font-heading font-semibold mb-2">
                Tags
              </label>
              <div className="flex items-center gap-1.5 flex-wrap">
                {post.tags.map((t) => (
                  <span
                    key={t}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/5 text-white/50 text-[11px]"
                  >
                    <Hash className="w-3 h-3" />
                    {t}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Media */}
          {post.media_urls.length > 0 && (
            <div>
              <label className="block text-[11px] text-[rgba(255,255,255,0.45)] uppercase tracking-wider font-heading font-semibold mb-2">
                Media
              </label>
              <div className="grid grid-cols-3 gap-2">
                {post.media_urls.map((url, i) => (
                  <div
                    key={i}
                    className="aspect-square rounded-lg bg-white/5 border border-[rgba(255,255,255,0.06)] flex items-center justify-center overflow-hidden"
                  >
                    <img src={url} alt="" className="w-full h-full object-cover" />
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Publish results */}
          {post.status === "published" && post.publish_results && Object.keys(post.publish_results).length > 0 && (
            <div>
              <label className="block text-[11px] text-[rgba(255,255,255,0.45)] uppercase tracking-wider font-heading font-semibold mb-2">
                Published Links
              </label>
              <div className="space-y-2">
                {Object.entries(post.publish_results).map(([platform, result]) => (
                  <div
                    key={platform}
                    className="flex items-center gap-2 p-2 rounded-lg bg-white/[0.02] border border-[rgba(255,255,255,0.04)]"
                  >
                    <PlatformIcon provider={platform} size="xs" />
                    <span className="text-xs text-white/60 flex-1">{platform}</span>
                    <ExternalLink className="w-3 h-3 text-white/30" />
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Metadata */}
          <div className="pt-3 border-t border-[rgba(255,255,255,0.04)]">
            <div className="grid grid-cols-2 gap-3 text-[11px]">
              <div>
                <span className="text-white/30">Created</span>
                <p className="text-white/50 mt-0.5">{formatDate(post.created_at)}</p>
              </div>
              <div>
                <span className="text-white/30">Updated</span>
                <p className="text-white/50 mt-0.5">{formatDate(post.updated_at)}</p>
              </div>
              {post.published_at && (
                <div>
                  <span className="text-white/30">Published</span>
                  <p className="text-white/50 mt-0.5">{formatDate(post.published_at)}</p>
                </div>
              )}
              <div>
                <span className="text-white/30">ID</span>
                <p className="text-white/30 mt-0.5 font-mono truncate">{post.id}</p>
              </div>
            </div>
          </div>
        </div>

        {/* Footer actions */}
        <div className="border-t border-[rgba(255,255,255,0.06)] px-5 py-3 flex items-center gap-2 bg-[rgba(255,255,255,0.01)]">
          {/* Status actions */}
          {actions.map((action) => {
            const Icon = action.icon;
            return (
              <button
                key={action.next}
                onClick={() => handleStatusChange(action.next)}
                disabled={saving}
                className={cn(
                  "flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors",
                  action.next === "scheduled"
                    ? "bg-blue-500/10 text-blue-400 hover:bg-blue-500/20"
                    : action.next === "cancelled"
                      ? "bg-red-500/10 text-red-400/60 hover:text-red-400"
                      : "bg-white/5 text-white/50 hover:text-white/70",
                )}
              >
                <Icon className="w-3.5 h-3.5" />
                {action.label}
              </button>
            );
          })}

          <div className="flex-1" />

          {/* Delete */}
          <button
            onClick={() => onDelete(post.id)}
            disabled={saving}
            className="p-1.5 rounded-lg text-white/20 hover:text-red-400 hover:bg-red-500/10 transition-colors"
          >
            <Trash2 className="w-4 h-4" />
          </button>

          {/* Save */}
          {dirty && (
            <button
              onClick={handleSave}
              disabled={saving}
              className="flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-[#DA4E24] text-white text-xs font-medium hover:bg-[#E8622C] transition-all disabled:opacity-30"
            >
              <Save className="w-3.5 h-3.5" />
              {saving ? "Saving..." : "Save"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
