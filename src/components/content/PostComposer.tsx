"use client";

import { useState, useCallback, useRef } from "react";
import { cn } from "@/lib/utils";
import {
  ImageIcon,
  Video,
  Hash,
  Send,
  Save,
  X,
} from "lucide-react";
import { PlatformIcon, getPlatformMeta } from "./PlatformIcon";
import { SocialAccount } from "@/lib/supabase";
import DateTimePicker from "./DateTimePicker";
import RichTextEditor from "./RichTextEditor";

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

  const connectedProviders = Array.from(new Set(accounts.filter((a) => a.status === "active").map((a) => a.provider)));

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
    tiktok: 2200,
    youtube: 5000,
  };

  const maxChars = selectedPlatforms.length > 0
    ? Math.min(...selectedPlatforms.map((p) => charCounts[p] || 5000))
    : 5000;


  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>, type: "image" | "video") => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    // Copy files before clearing input (clearing can empty the live FileList)
    const fileArray = Array.from(files);
    e.target.value = "";
    setUploading(true);
    setUploadError(null);
    console.log(`[PostComposer] File select: ${fileArray.length} ${type}(s)`);
    try {
      for (const file of fileArray) {
        console.log(`[PostComposer] Uploading: ${file.name} (${file.type}, ${(file.size / 1024 / 1024).toFixed(2)}MB)`);

        // Step 1: Get a signed upload URL from our API
        const signRes = await fetch("/api/content/media/sign", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ fileName: file.name, contentType: file.type }),
        });
        console.log(`[PostComposer] Sign response: ${signRes.status} ${signRes.statusText}`);
        if (!signRes.ok) {
          const err = await signRes.json().catch(() => ({ error: `Sign failed (${signRes.status})` }));
          console.error("[PostComposer] Sign error:", err);
          setUploadError(err.error || `Sign failed (${signRes.status})`);
          break;
        }
        const signData = await signRes.json();
        const { signedUrl, publicUrl } = signData;
        console.log(`[PostComposer] Got signed URL (length: ${signedUrl?.length}), publicUrl: ${publicUrl?.slice(0, 60)}`);

        // Step 2: Upload file directly to Supabase Storage using the signed URL
        console.log(`[PostComposer] Uploading to Supabase Storage...`);
        const uploadRes = await fetch(signedUrl, {
          method: "PUT",
          headers: {
            "Content-Type": file.type,
            "x-upsert": "false",
          },
          body: file,
        });
        console.log(`[PostComposer] Storage upload response: ${uploadRes.status} ${uploadRes.statusText}`);

        if (!uploadRes.ok) {
          const errText = await uploadRes.text().catch(() => `Upload failed (${uploadRes.status})`);
          console.error("[PostComposer] Storage upload error:", errText);
          setUploadError(errText || `Upload failed (${uploadRes.status})`);
          break;
        }

        console.log(`[PostComposer] Upload success: ${file.name} -> ${publicUrl?.slice(0, 60)}`);
        setMediaFiles((prev) => [...prev, { name: file.name, type, url: publicUrl }]);
      }
    } catch (err) {
      console.error("[PostComposer] Upload exception:", err);
      setUploadError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
    }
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
    <div className="relative border border-[rgba(255,255,255,0.08)] rounded-xl bg-[#0A0A0A] overflow-hidden">
      {/* Hidden file inputs — at root level, outside Tiptap editor DOM */}
      <input
        ref={imageInputRef}
        type="file"
        accept="image/jpeg,image/png,image/gif,image/webp,image/*"
        multiple
        tabIndex={-1}
        style={{ position: "absolute", width: 0, height: 0, opacity: 0, overflow: "hidden", pointerEvents: "none" }}
        onChange={(e) => handleFileSelect(e, "image")}
      />
      <input
        ref={videoInputRef}
        type="file"
        accept="video/mp4,video/quicktime,video/webm,video/*"
        tabIndex={-1}
        style={{ position: "absolute", width: 0, height: 0, opacity: 0, overflow: "hidden", pointerEvents: "none" }}
        onChange={(e) => handleFileSelect(e, "video")}
      />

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
          <span className="text-[11px] text-[rgba(255,255,255,0.85)] uppercase tracking-wider font-heading font-semibold">Publish to:</span>
          {connectedProviders.length === 0 ? (
            <span className="text-xs text-[rgba(255,255,255,0.6)]">No accounts connected</span>
          ) : (
            connectedProviders.map((provider) => (
              <button
                key={provider}
                onClick={() => togglePlatform(provider)}
                className={cn(
                  "flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium transition-all",
                  selectedPlatforms.includes(provider)
                    ? "ring-1 ring-[rgba(255,255,255,0.2)] bg-[rgba(255,255,255,0.1)] text-white"
                    : "bg-[rgba(255,255,255,0.05)] text-[rgba(255,255,255,0.7)] hover:text-[rgba(255,255,255,0.9)]",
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
        <RichTextEditor
          content=""
          onChange={setText}
          maxLength={maxChars}
          placeholder="What do you want to share?"
        />

        {/* Media previews */}
        {mediaFiles.length > 0 && (
          <div className="flex items-center gap-2 flex-wrap pb-3">
            {mediaFiles.map((f, i) => (
              <div key={i} className="relative group">
                {f.type === "image" ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={f.url} alt="" className="w-16 h-16 rounded-lg object-cover border border-[rgba(255,255,255,0.08)]" />
                ) : (
                  <video
                    src={f.url}
                    muted
                    className="w-16 h-16 rounded-lg object-cover border border-[rgba(255,255,255,0.08)] bg-black"
                  />
                )}
                <button
                  onClick={() => removeMedia(i)}
                  className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-[#0A0A0A] border border-[rgba(255,255,255,0.1)] flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                >
                  <X className="w-3 h-3 text-[rgba(255,255,255,0.5)]" />
                </button>
                <span className="absolute bottom-1 left-1 text-[8px] text-[rgba(255,255,255,0.7)] bg-black/60 rounded px-1">{f.name.slice(0, 10)}</span>
              </div>
            ))}
          </div>
        )}

        {/* Upload error */}
        {uploadError && (
          <p className="text-[10px] text-red-400 pb-2">{uploadError}</p>
        )}

        {/* Media upload buttons */}
        <div className="flex items-center gap-2 pt-3 border-t border-[rgba(255,255,255,0.04)]">
          <button
            type="button"
            onClick={(evt) => {
              evt.preventDefault();
              evt.stopPropagation();
              imageInputRef.current?.click();
            }}
            disabled={uploading}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[rgba(255,255,255,0.7)] hover:text-[rgba(255,255,255,0.9)] hover:bg-[rgba(255,255,255,0.05)] text-xs transition-colors cursor-pointer disabled:opacity-30"
          >
            <ImageIcon className="w-3.5 h-3.5" />
            {uploading ? "Uploading..." : "Image"}
          </button>
          <button
            type="button"
            onClick={(evt) => {
              evt.preventDefault();
              evt.stopPropagation();
              videoInputRef.current?.click();
            }}
            disabled={uploading}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[rgba(255,255,255,0.7)] hover:text-[rgba(255,255,255,0.9)] hover:bg-[rgba(255,255,255,0.05)] text-xs transition-colors cursor-pointer disabled:opacity-30"
          >
            <Video className="w-3.5 h-3.5" />
            Video
          </button>
          <div className="flex-1" />
        </div>
      </div>

      {/* Tags */}
      <div className="px-4 pb-3">
        <div className="flex items-center gap-2 flex-wrap">
          {tags.map((t) => (
            <span
              key={t}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[rgba(255,255,255,0.05)] text-[rgba(255,255,255,0.8)] text-[11px]"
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
            className="bg-transparent text-[11px] text-[rgba(255,255,255,0.8)] placeholder:text-[rgba(255,255,255,0.35)] outline-none w-20"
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
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[rgba(255,255,255,0.05)] text-[rgba(255,255,255,0.8)] hover:text-white hover:bg-[rgba(255,255,255,0.1)] text-xs font-medium transition-colors disabled:opacity-30"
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
