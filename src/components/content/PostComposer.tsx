"use client";

import { useState, useCallback, useRef } from "react";
import { cn } from "@/lib/utils";
import {
  Image,
  Video,
  Hash,
  Send,
  Save,
  X,
  Palette,
} from "lucide-react";
import { PlatformIcon, PlatformBadge, SUPPORTED_PLATFORMS, getPlatformMeta } from "./PlatformIcon";
import { SocialAccount } from "@/lib/supabase";
import DateTimePicker from "./DateTimePicker";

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
  const [mediaFiles, setMediaFiles] = useState<{ name: string; type: string; url: string }[]>([]);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);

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
    linkedin: 3000,
    instagram: 2200,
    facebook: 63206,
    tiktok: 2200,
    threads: 500,
  };

  const maxChars = selectedPlatforms.length > 0
    ? Math.min(...selectedPlatforms.map((p) => charCounts[p] || 5000))
    : 5000;

  const isOverLimit = text.length > maxChars;

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>, type: "image" | "video") => {
    const files = e.target.files;
    if (!files) return;
    const newFiles = Array.from(files).map((f) => ({
      name: f.name,
      type,
      url: URL.createObjectURL(f),
    }));
    setMediaFiles((prev) => [...prev, ...newFiles]);
    e.target.value = "";
  };

  const removeMedia = (index: number) => {
    setMediaFiles((prev) => {
      const next = [...prev];
      URL.revokeObjectURL(next[index].url);
      next.splice(index, 1);
      return next;
    });
  };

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
          media_urls: mediaFiles.map((f) => f.url),
        });
      } finally {
        setSaving(false);
      }
    },
    [text, selectedPlatforms, scheduledDate, tags, mediaFiles, onSave],
  );

  return (
    <div className="border border-[rgba(255,255,255,0.08)] rounded-xl bg-[#0A0A0A] overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-[rgba(255,255,255,0.06)]">
        <h3 className="text-sm font-heading font-semibold text-white">New Post</h3>
        <button onClick={onCancel} className="p-1 rounded hover:bg-white/5 text-[rgba(255,255,255,0.4)] hover:text-[rgba(255,255,255,0.7)]">
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Platform selector */}
      <div className="px-4 py-3 border-b border-[rgba(255,255,255,0.06)]">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-[11px] text-[rgba(255,255,255,0.45)] uppercase tracking-wider font-heading font-semibold">Publish to:</span>
          {connectedProviders.length === 0 ? (
            <span className="text-xs text-[rgba(255,255,255,0.3)]">No accounts connected</span>
          ) : (
            connectedProviders.map((provider) => (
              <button
                key={provider}
                onClick={() => togglePlatform(provider)}
                className={cn(
                  "flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium transition-all",
                  selectedPlatforms.includes(provider)
                    ? "ring-1 ring-[rgba(255,255,255,0.2)] bg-[rgba(255,255,255,0.1)] text-white"
                    : "bg-[rgba(255,255,255,0.05)] text-[rgba(255,255,255,0.4)] hover:text-[rgba(255,255,255,0.6)]",
                )}
              >
                <PlatformIcon provider={provider} size="xs" />
                {getPlatformMeta(provider).label}
              </button>
            ))
          )}
        </div>
      </div>

      {/* Editor area */}
      <div className="px-4 py-4">
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="What do you want to share?"
          className="w-full bg-transparent text-white text-sm placeholder:text-[rgba(255,255,255,0.2)] resize-none outline-none min-h-[160px] leading-relaxed"
          autoFocus
        />

        {/* Media previews */}
        {mediaFiles.length > 0 && (
          <div className="flex items-center gap-2 flex-wrap pb-3">
            {mediaFiles.map((f, i) => (
              <div key={i} className="relative group">
                {f.type === "image" ? (
                  <img src={f.url} alt="" className="w-16 h-16 rounded-lg object-cover border border-[rgba(255,255,255,0.08)]" />
                ) : (
                  <div className="w-16 h-16 rounded-lg border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.03)] flex items-center justify-center">
                    <Video className="w-5 h-5 text-[rgba(255,255,255,0.3)]" />
                  </div>
                )}
                <button
                  onClick={() => removeMedia(i)}
                  className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-[#0A0A0A] border border-[rgba(255,255,255,0.1)] flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                >
                  <X className="w-3 h-3 text-[rgba(255,255,255,0.5)]" />
                </button>
                <span className="absolute bottom-1 left-1 text-[8px] text-[rgba(255,255,255,0.4)] bg-black/60 rounded px-1">{f.name.slice(0, 10)}</span>
              </div>
            ))}
          </div>
        )}

        {/* Media upload buttons */}
        <div className="flex items-center gap-2 pt-3 border-t border-[rgba(255,255,255,0.04)]">
          <input ref={imageInputRef} type="file" accept="image/*" multiple className="hidden" onChange={(e) => handleFileSelect(e, "image")} />
          <input ref={videoInputRef} type="file" accept="video/*" className="hidden" onChange={(e) => handleFileSelect(e, "video")} />

          <button
            onClick={() => imageInputRef.current?.click()}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[rgba(255,255,255,0.4)] hover:text-[rgba(255,255,255,0.6)] hover:bg-[rgba(255,255,255,0.05)] text-xs transition-colors"
          >
            <Image className="w-3.5 h-3.5" />
            Image
          </button>
          <button
            onClick={() => videoInputRef.current?.click()}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[rgba(255,255,255,0.4)] hover:text-[rgba(255,255,255,0.6)] hover:bg-[rgba(255,255,255,0.05)] text-xs transition-colors"
          >
            <Video className="w-3.5 h-3.5" />
            Video
          </button>
          <button
            onClick={() => alert("Design editor coming soon — this will open a Polotno-based graphics editor.")}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[rgba(255,255,255,0.4)] hover:text-[rgba(255,255,255,0.6)] hover:bg-[rgba(255,255,255,0.05)] text-xs transition-colors"
          >
            <Palette className="w-3.5 h-3.5" />
            Design
          </button>
          <div className="flex-1" />
          <span className={cn("text-[11px] tabular-nums", isOverLimit ? "text-red-400" : "text-[rgba(255,255,255,0.3)]")}>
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
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[rgba(255,255,255,0.05)] text-[rgba(255,255,255,0.6)] text-[11px]"
            >
              <Hash className="w-3 h-3" />
              {t}
              <button onClick={() => setTags(tags.filter((x) => x !== t))} className="hover:text-[rgba(255,255,255,0.9)]">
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
            className="bg-transparent text-[11px] text-[rgba(255,255,255,0.5)] placeholder:text-[rgba(255,255,255,0.2)] outline-none w-20"
          />
        </div>
      </div>

      {/* Footer */}
      <div className="flex items-center justify-between px-4 py-3 border-t border-[rgba(255,255,255,0.06)] bg-[rgba(255,255,255,0.02)]">
        <div className="w-[200px]">
          <DateTimePicker
            value={scheduledDate}
            onChange={setScheduledDate}
            placeholder="Schedule for..."
          />
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => handleSave("draft")}
            disabled={saving || !text.trim()}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[rgba(255,255,255,0.05)] text-[rgba(255,255,255,0.6)] hover:text-white hover:bg-[rgba(255,255,255,0.1)] text-xs font-medium transition-colors disabled:opacity-30"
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
