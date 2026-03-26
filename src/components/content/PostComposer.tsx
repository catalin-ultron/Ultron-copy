"use client";

import { useState, useCallback } from "react";
import { cn } from "@/lib/utils";
import {
  Image,
  Video,
  Smile,
  Bold,
  Italic,
  List,
  Link2,
  AtSign,
  Hash,
  Calendar,
  Clock,
  Send,
  Save,
  X,
  Sparkles,
  ChevronDown,
  Palette,
} from "lucide-react";
import { PlatformIcon, PlatformBadge, SUPPORTED_PLATFORMS, getPlatformMeta } from "./PlatformIcon";
import { SocialAccount } from "@/lib/supabase";

type Props = {
  accounts: SocialAccount[];
  initialDate?: Date | null;
  onSave: (post: {
    plain_text: string;
    platforms: string[];
    scheduled_at: string | null;
    status: "draft" | "scheduled";
    tags: string[];
    media_urls: string[];
  }) => Promise<void>;
  onCancel: () => void;
};

export default function PostComposer({ accounts, initialDate, onSave, onCancel }: Props) {
  const [text, setText] = useState("");
  const [selectedPlatforms, setSelectedPlatforms] = useState<string[]>([]);
  const [scheduledDate, setScheduledDate] = useState(
    initialDate ? initialDate.toISOString().slice(0, 16) : "",
  );
  const [tags, setTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState("");
  const [saving, setSaving] = useState(false);
  const [showPlatformPicker, setShowPlatformPicker] = useState(false);

  const connectedProviders = [...new Set(accounts.filter((a) => a.status === "active").map((a) => a.provider))];

  const togglePlatform = (provider: string) => {
    setSelectedPlatforms((prev) =>
      prev.includes(provider) ? prev.filter((p) => p !== provider) : [...prev, provider],
    );
  };

  const addTag = () => {
    const t = tagInput.trim().toLowerCase();
    if (t && !tags.includes(t)) {
      setTags([...tags, t]);
      setTagInput("");
    }
  };

  const charCounts: Record<string, number> = {
    x: 280,
    twitter: 280,
    linkedin: 3000,
    instagram: 2200,
    facebook: 63206,
    tiktok: 2200,
    threads: 500,
    bluesky: 300,
    mastodon: 500,
  };

  const maxChars = selectedPlatforms.length > 0
    ? Math.min(...selectedPlatforms.map((p) => charCounts[p] || 5000))
    : 5000;

  const isOverLimit = text.length > maxChars;

  const handleSave = useCallback(
    async (status: "draft" | "scheduled") => {
      if (!text.trim()) return;
      setSaving(true);
      try {
        await onSave({
          plain_text: text,
          platforms: selectedPlatforms,
          scheduled_at: scheduledDate ? new Date(scheduledDate).toISOString() : null,
          status,
          tags,
          media_urls: [],
        });
      } finally {
        setSaving(false);
      }
    },
    [text, selectedPlatforms, scheduledDate, tags, onSave],
  );

  return (
    <div className="border border-[rgba(255,255,255,0.08)] rounded-xl bg-[#0A0A0A] overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-[rgba(255,255,255,0.06)]">
        <h3 className="text-sm font-heading font-semibold text-white">New Post</h3>
        <button onClick={onCancel} className="p-1 rounded hover:bg-white/5 text-white/40 hover:text-white/70">
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Platform selector */}
      <div className="px-4 py-3 border-b border-[rgba(255,255,255,0.06)]">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-[11px] text-[rgba(255,255,255,0.45)] uppercase tracking-wider font-heading font-semibold">Publish to:</span>
          {connectedProviders.length === 0 ? (
            <span className="text-xs text-white/30">No accounts connected</span>
          ) : (
            connectedProviders.map((provider) => (
              <button
                key={provider}
                onClick={() => togglePlatform(provider)}
                className={cn(
                  "flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium transition-all",
                  selectedPlatforms.includes(provider)
                    ? "ring-1 ring-white/20 bg-white/10 text-white"
                    : "bg-white/5 text-white/40 hover:text-white/60",
                )}
              >
                <PlatformIcon provider={provider} size="xs" />
                {getPlatformMeta(provider).label}
              </button>
            ))
          )}
          {connectedProviders.length === 0 && (
            <a href="/dashboard/content/accounts" className="text-xs text-[#DA4E24] hover:underline">
              Connect accounts
            </a>
          )}
        </div>
      </div>

      {/* Editor area */}
      <div className="px-4 py-4">
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="What do you want to share?"
          className="w-full bg-transparent text-white text-sm placeholder:text-white/20 resize-none outline-none min-h-[160px] leading-relaxed"
          autoFocus
        />

        {/* Media upload area */}
        <div className="flex items-center gap-2 pt-3 border-t border-[rgba(255,255,255,0.04)]">
          <button className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-white/40 hover:text-white/60 hover:bg-white/5 text-xs transition-colors">
            <Image className="w-3.5 h-3.5" />
            Image
          </button>
          <button className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-white/40 hover:text-white/60 hover:bg-white/5 text-xs transition-colors">
            <Video className="w-3.5 h-3.5" />
            Video
          </button>
          <button className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-white/40 hover:text-white/60 hover:bg-white/5 text-xs transition-colors">
            <Palette className="w-3.5 h-3.5" />
            Design
          </button>
          <button className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-white/40 hover:text-white/60 hover:bg-white/5 text-xs transition-colors">
            <Sparkles className="w-3.5 h-3.5" />
            AI Assist
          </button>
          <div className="flex-1" />
          <span className={cn("text-[11px] tabular-nums", isOverLimit ? "text-red-400" : "text-white/30")}>
            {text.length}/{maxChars}
          </span>
        </div>
      </div>

      {/* Tags */}
      <div className="px-4 pb-3">
        <div className="flex items-center gap-2 flex-wrap">
          {tags.map((t) => (
            <span
              key={t}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/5 text-white/60 text-[11px]"
            >
              <Hash className="w-3 h-3" />
              {t}
              <button onClick={() => setTags(tags.filter((x) => x !== t))} className="hover:text-white/90">
                <X className="w-2.5 h-2.5" />
              </button>
            </span>
          ))}
          <input
            value={tagInput}
            onChange={(e) => setTagInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                addTag();
              }
            }}
            placeholder="Add tag..."
            className="bg-transparent text-[11px] text-white/50 placeholder:text-white/20 outline-none w-20"
          />
        </div>
      </div>

      {/* Footer */}
      <div className="flex items-center justify-between px-4 py-3 border-t border-[rgba(255,255,255,0.06)] bg-[rgba(255,255,255,0.02)]">
        <div className="flex items-center gap-2">
          <Calendar className="w-3.5 h-3.5 text-white/30" />
          <input
            type="datetime-local"
            value={scheduledDate}
            onChange={(e) => setScheduledDate(e.target.value)}
            className="bg-transparent text-xs text-white/60 outline-none [color-scheme:dark]"
          />
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => handleSave("draft")}
            disabled={saving || !text.trim()}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/5 text-[rgba(255,255,255,0.6)] hover:text-white hover:bg-white/10 text-xs font-medium transition-colors disabled:opacity-30"
          >
            <Save className="w-3.5 h-3.5" />
            Save Draft
          </button>
          <button
            onClick={() => handleSave("scheduled")}
            disabled={saving || !text.trim() || selectedPlatforms.length === 0 || !scheduledDate}
            className="flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-[#DA4E24] text-white text-xs font-medium transition-all hover:bg-[#E8622C] disabled:opacity-30"
          >
            <Send className="w-3.5 h-3.5" />
            Schedule
          </button>
        </div>
      </div>
    </div>
  );
}
