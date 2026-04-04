"use client";

import { useState, useCallback, useRef } from "react";
import { SocialPost } from "@/lib/supabase";
import { cn, formatDate } from "@/lib/utils";
import { PlatformBadge, PlatformIcon } from "./PlatformIcon";
import {
  X,
  Save,
  Send,
  Trash2,
  Calendar,
  XCircle,
  Hash,
  Copy,
  ExternalLink,
  RotateCcw,
  ImageIcon,
  FileText,
  Film,
  Plus,
  ChevronLeft,
  ChevronRight,
  Heart,
  MessageCircle,
  Repeat2,
  Share,
  ThumbsUp,
  Eye,
} from "lucide-react";
import DateTimePicker from "./DateTimePicker";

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
  draft: { label: "Draft", className: "text-white/70 bg-white/5 border-white/10" },
  scheduled: { label: "Scheduled", className: "text-blue-400 bg-blue-500/10 border-blue-500/20" },
  publishing: { label: "Publishing...", className: "text-yellow-400 bg-yellow-500/10 border-yellow-500/20" },
  published: { label: "Published", className: "text-emerald-400 bg-emerald-500/10 border-emerald-500/20" },
  failed: { label: "Failed", className: "text-red-400 bg-red-500/10 border-red-500/20" },
  cancelled: { label: "Cancelled", className: "text-white/60 bg-white/5 border-white/5" },
};

// Platform preview mock engagement
function PlatformPreview({ platform, text, mediaUrls }: { platform: string; text: string; mediaUrls: string[] }) {
  const isImage = (url: string) => /\.(jpg|jpeg|png|gif|webp)/i.test(url);
  const firstImage = mediaUrls.find(isImage);

  if (platform === "x" || platform === "twitter") {
    return (
      <div className="bg-black rounded-xl border border-[rgba(255,255,255,0.1)] overflow-hidden">
        <div className="p-3">
          <div className="flex items-start gap-2.5">
            <div className="w-9 h-9 rounded-full bg-[rgba(255,255,255,0.1)] flex-shrink-0" />
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="text-sm font-semibold text-white">Your Brand</span>
                <span className="text-xs text-white/40">@yourbrand · now</span>
              </div>
              <p className="text-sm text-white/90 mt-1 whitespace-pre-wrap leading-relaxed">{text?.slice(0, 280) || "Your post content..."}</p>
              {firstImage && (
                <div className="mt-2.5 rounded-xl overflow-hidden border border-[rgba(255,255,255,0.1)]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={firstImage} alt="" className="w-full max-h-[200px] object-cover" />
                </div>
              )}
              <div className="flex items-center justify-between mt-3 text-white/30 max-w-[280px]">
                <button className="flex items-center gap-1.5 hover:text-blue-400 transition-colors">
                  <MessageCircle className="w-3.5 h-3.5" /><span className="text-xs">12</span>
                </button>
                <button className="flex items-center gap-1.5 hover:text-green-400 transition-colors">
                  <Repeat2 className="w-3.5 h-3.5" /><span className="text-xs">4</span>
                </button>
                <button className="flex items-center gap-1.5 hover:text-red-400 transition-colors">
                  <Heart className="w-3.5 h-3.5" /><span className="text-xs">28</span>
                </button>
                <button className="flex items-center gap-1.5 hover:text-blue-400 transition-colors">
                  <Eye className="w-3.5 h-3.5" /><span className="text-xs">1.2K</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (platform === "linkedin") {
    return (
      <div className="bg-[#1B1F23] rounded-xl border border-[rgba(255,255,255,0.1)] overflow-hidden">
        <div className="p-3">
          <div className="flex items-start gap-2.5">
            <div className="w-10 h-10 rounded-full bg-[rgba(255,255,255,0.1)] flex-shrink-0" />
            <div>
              <span className="text-sm font-semibold text-white">Your Name</span>
              <p className="text-[10px] text-white/40">Founder · 1st</p>
              <p className="text-[10px] text-white/30">Just now · <span className="inline-block">🌐</span></p>
            </div>
          </div>
          <p className="text-sm text-white/85 mt-3 whitespace-pre-wrap leading-relaxed">{text?.slice(0, 700) || "Your post content..."}</p>
          {text && text.length > 700 && <button className="text-xs text-white/50 mt-1">...see more</button>}
        </div>
        {firstImage && (
          <div className="border-t border-[rgba(255,255,255,0.06)]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={firstImage} alt="" className="w-full max-h-[220px] object-cover" />
          </div>
        )}
        <div className="px-3 py-1.5 border-t border-[rgba(255,255,255,0.06)] flex items-center justify-between text-white/30 text-[10px]">
          <span>24 reactions</span>
          <span>3 comments · 1 repost</span>
        </div>
        <div className="px-3 py-2 border-t border-[rgba(255,255,255,0.06)] flex items-center justify-around">
          {[
            { icon: ThumbsUp, label: "Like" },
            { icon: MessageCircle, label: "Comment" },
            { icon: Repeat2, label: "Repost" },
            { icon: Share, label: "Send" },
          ].map(({ icon: Icon, label }) => (
            <button key={label} className="flex items-center gap-1.5 text-[11px] text-white/40 hover:text-white/60 transition-colors py-1">
              <Icon className="w-3.5 h-3.5" />{label}
            </button>
          ))}
        </div>
      </div>
    );
  }

  if (platform === "instagram") {
    return (
      <div className="bg-black rounded-xl border border-[rgba(255,255,255,0.1)] overflow-hidden">
        <div className="flex items-center gap-2.5 px-3 py-2.5">
          <div className="w-8 h-8 rounded-full bg-gradient-to-br from-purple-500 via-pink-500 to-orange-400 p-[1.5px]">
            <div className="w-full h-full rounded-full bg-black" />
          </div>
          <span className="text-xs font-semibold text-white">yourbrand</span>
        </div>
        {firstImage ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={firstImage} alt="" className="w-full aspect-square object-cover" />
        ) : (
          <div className="w-full aspect-square bg-[rgba(255,255,255,0.03)] flex items-center justify-center">
            <ImageIcon className="w-10 h-10 text-white/10" />
          </div>
        )}
        <div className="px-3 py-2 flex items-center gap-3 text-white/70">
          <Heart className="w-5 h-5" />
          <MessageCircle className="w-5 h-5" />
          <Share className="w-5 h-5" />
        </div>
        <div className="px-3 pb-2.5">
          <p className="text-xs text-white/60 mb-1">142 likes</p>
          <p className="text-xs text-white/85">
            <span className="font-semibold">yourbrand</span>{" "}
            {text?.slice(0, 200) || "Your caption..."}
          </p>
        </div>
      </div>
    );
  }

  // Generic fallback
  return (
    <div className="bg-[rgba(255,255,255,0.03)] rounded-xl border border-[rgba(255,255,255,0.06)] p-4">
      <div className="flex items-center gap-2 mb-3">
        <div className="w-8 h-8 rounded-full bg-[rgba(255,255,255,0.08)]" />
        <div>
          <span className="text-xs font-semibold text-white">Your Brand</span>
          <p className="text-[10px] text-white/30">Just now</p>
        </div>
      </div>
      <p className="text-sm text-white/80 whitespace-pre-wrap leading-relaxed">{text?.slice(0, 500) || "Your post content..."}</p>
      {firstImage && (
        <div className="mt-3 rounded-lg overflow-hidden">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={firstImage} alt="" className="w-full max-h-[200px] object-cover" />
        </div>
      )}
    </div>
  );
}

export default function PostDetailPanel({ post, onClose, onUpdate, onDelete }: Props) {
  const [text, setText] = useState(post.plain_text || "");
  const [scheduledAt, setScheduledAt] = useState(
    post.scheduled_at ? new Date(post.scheduled_at).toISOString().slice(0, 16) : "",
  );
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [mediaPreviewIndex, setMediaPreviewIndex] = useState(0);
  const [rightTab, setRightTab] = useState<"preview" | "assets">("preview");
  const fileInputRef = useRef<HTMLInputElement>(null);

  const status = STATUS_DISPLAY[post.status] || STATUS_DISPLAY.draft;
  const actions = STATUS_ACTIONS[post.status] || [];
  const hasMedia = post.media_urls.length > 0;
  const previewPlatform = post.platforms[0] || "x";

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

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    e.target.value = "";
    setUploading(true);
    setUploadError(null);
    console.log(`[PostDetailPanel] Upload started: ${files.length} file(s)`);

    const newUrls = [...post.media_urls];
    for (const file of Array.from(files)) {
      console.log(`[PostDetailPanel] Uploading: ${file.name} (${file.type}, ${(file.size / 1024 / 1024).toFixed(2)}MB)`);
      try {
        // Step 1: Get signed upload URL (tiny JSON request)
        console.log("[PostDetailPanel] Requesting signed URL...");
        const signRes = await fetch("/api/content/media/sign", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ fileName: file.name, contentType: file.type }),
        });
        console.log(`[PostDetailPanel] Sign response: ${signRes.status}`);
        if (!signRes.ok) {
          const err = await signRes.json().catch(() => ({ error: `Sign failed (${signRes.status})` }));
          console.error("[PostDetailPanel] Sign error:", err);
          setUploadError(err.error || `Sign failed (${signRes.status})`);
          break;
        }
        const { signedUrl, publicUrl } = await signRes.json();
        console.log(`[PostDetailPanel] Got signed URL, uploading to storage...`);

        // Step 2: Upload directly to Supabase Storage
        const uploadRes = await fetch(signedUrl, {
          method: "PUT",
          headers: { "Content-Type": file.type, "x-upsert": "false" },
          body: file,
        });
        console.log(`[PostDetailPanel] Storage upload response: ${uploadRes.status}`);

        if (!uploadRes.ok) {
          const errText = await uploadRes.text().catch(() => `Upload failed (${uploadRes.status})`);
          console.error("[PostDetailPanel] Storage upload error:", errText);
          setUploadError(errText || `Upload failed (${uploadRes.status})`);
          break;
        }

        console.log(`[PostDetailPanel] Upload success: ${publicUrl?.slice(0, 60)}`);
        newUrls.push(publicUrl);
      } catch (err) {
        console.error("[PostDetailPanel] Upload exception:", err);
        setUploadError(err instanceof Error ? err.message : "Upload failed — check connection");
      }
    }

    if (newUrls.length > post.media_urls.length) {
      console.log(`[PostDetailPanel] Updating post with ${newUrls.length} media URLs`);
      await onUpdate(post.id, { media_urls: newUrls });
    }
    setUploading(false);
  };

  const isVideo = (url: string) => /\.(mp4|mov|webm|avi)/i.test(url);
  const isPdf = (url: string) => /\.pdf$/i.test(url);

  return (
    <div className="fixed inset-y-0 right-0 w-full max-w-[960px] z-50 flex">
      {/* Backdrop */}
      <div className="fixed inset-0 bg-black/50" onClick={onClose} />

      {/* Panel */}
      <div className="relative ml-auto w-full max-w-[960px] bg-[#0A0A0A] border-l border-[rgba(255,255,255,0.08)] flex flex-col h-full overflow-hidden">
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

        {/* Wizard body — two columns */}
        <div className="flex-1 overflow-y-auto">
          <div className="flex min-h-full">
            {/* Left column — content */}
            <div className="flex-1 p-5 space-y-5 min-w-0 border-r border-[rgba(255,255,255,0.04)]">
              {/* Platforms */}
              <div>
                <label className="block text-[11px] text-[rgba(255,255,255,0.85)] uppercase tracking-wider font-heading font-semibold mb-2">
                  Platforms
                </label>
                <div className="flex items-center gap-1.5 flex-wrap">
                  {post.platforms.length > 0 ? (
                    post.platforms.map((p) => <PlatformBadge key={p} provider={p} />)
                  ) : (
                    <span className="text-xs text-white/60">No platforms selected</span>
                  )}
                </div>
              </div>

              {/* Text editor */}
              <div>
                <label className="block text-[11px] text-[rgba(255,255,255,0.85)] uppercase tracking-wider font-heading font-semibold mb-2">
                  Content
                </label>
                <textarea
                  value={text}
                  onChange={(e) => {
                    setText(e.target.value);
                    setDirty(true);
                  }}
                  rows={14}
                  className="w-full bg-white/[0.03] border border-[rgba(255,255,255,0.08)] rounded-lg px-3 py-2.5 text-sm text-white placeholder:text-white/20 outline-none focus:border-[#DA4E24]/50 resize-none leading-relaxed"
                />
                <div className="flex items-center justify-between mt-1">
                  <span className="text-[10px] text-white/60">{text.length} characters</span>
                  <button
                    onClick={() => navigator.clipboard.writeText(text)}
                    className="flex items-center gap-1 text-[10px] text-white/50 hover:text-white/70 transition-colors"
                  >
                    <Copy className="w-3 h-3" /> Copy
                  </button>
                </div>
              </div>

              {/* Schedule */}
              <div>
                <label className="block text-[11px] text-[rgba(255,255,255,0.85)] uppercase tracking-wider font-heading font-semibold mb-2">
                  Schedule
                </label>
                <DateTimePicker
                  value={scheduledAt}
                  onChange={(v) => { setScheduledAt(v); setDirty(true); }}
                  placeholder="Pick a date & time"
                />
              </div>

              {/* Tags */}
              {post.tags.length > 0 && (
                <div>
                  <label className="block text-[11px] text-[rgba(255,255,255,0.85)] uppercase tracking-wider font-heading font-semibold mb-2">
                    Tags
                  </label>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {post.tags.map((t) => (
                      <span
                        key={t}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/5 text-white/80 text-[11px]"
                      >
                        <Hash className="w-3 h-3" />
                        {t}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Publish results */}
              {post.status === "published" && post.publish_results && Object.keys(post.publish_results).length > 0 && (
                <div>
                  <label className="block text-[11px] text-[rgba(255,255,255,0.85)] uppercase tracking-wider font-heading font-semibold mb-2">
                    Published Links
                  </label>
                  <div className="space-y-2">
                    {Object.entries(post.publish_results).map(([platform]) => (
                      <div
                        key={platform}
                        className="flex items-center gap-2 p-2 rounded-lg bg-white/[0.02] border border-[rgba(255,255,255,0.04)]"
                      >
                        <PlatformIcon provider={platform} size="xs" />
                        <span className="text-xs text-white/80 flex-1">{platform}</span>
                        <ExternalLink className="w-3 h-3 text-white/50" />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Metadata */}
              <div className="pt-3 border-t border-[rgba(255,255,255,0.04)]">
                <div className="grid grid-cols-2 gap-3 text-[11px]">
                  <div>
                    <span className="text-white/60">Created</span>
                    <p className="text-white/80 mt-0.5">{formatDate(post.created_at)}</p>
                  </div>
                  <div>
                    <span className="text-white/60">Updated</span>
                    <p className="text-white/80 mt-0.5">{formatDate(post.updated_at)}</p>
                  </div>
                  {post.published_at && (
                    <div>
                      <span className="text-white/60">Published</span>
                      <p className="text-white/80 mt-0.5">{formatDate(post.published_at)}</p>
                    </div>
                  )}
                  <div>
                    <span className="text-white/60">ID</span>
                    <p className="text-white/60 mt-0.5 font-mono truncate">{post.id}</p>
                  </div>
                </div>
              </div>
            </div>

            {/* Right column — Preview + Assets */}
            <div className="w-[400px] shrink-0 bg-[rgba(255,255,255,0.01)] flex flex-col">
              {/* Tab headers */}
              <div className="flex border-b border-[rgba(255,255,255,0.04)]">
                <button
                  onClick={() => setRightTab("preview")}
                  className={cn(
                    "flex-1 px-4 py-3 text-[11px] uppercase tracking-wider font-heading font-semibold transition-colors text-center",
                    rightTab === "preview" ? "text-white border-b-2 border-[#DA4E24]" : "text-white/40 hover:text-white/60"
                  )}
                >
                  Preview
                </button>
                <button
                  onClick={() => setRightTab("assets")}
                  className={cn(
                    "flex-1 px-4 py-3 text-[11px] uppercase tracking-wider font-heading font-semibold transition-colors text-center",
                    rightTab === "assets" ? "text-white border-b-2 border-[#DA4E24]" : "text-white/40 hover:text-white/60"
                  )}
                >
                  Assets {hasMedia && <span className="text-[9px] ml-1 opacity-60">({post.media_urls.length})</span>}
                </button>
              </div>

              {rightTab === "preview" ? (
                /* Live preview */
                <div className="flex-1 overflow-y-auto p-4 space-y-3">
                  {/* Platform switcher if multiple */}
                  {post.platforms.length > 1 && (
                    <div className="flex items-center gap-1.5 mb-2">
                      {post.platforms.map((p) => (
                        <button
                          key={p}
                          onClick={() => {/* preview platform state could be added */}}
                          className="text-[10px] px-2 py-1 rounded-full bg-white/5 text-white/60 capitalize"
                        >
                          {p}
                        </button>
                      ))}
                    </div>
                  )}
                  <PlatformPreview platform={previewPlatform} text={text} mediaUrls={post.media_urls} />

                  {/* Upload shortcut in preview */}
                  <div className="pt-3">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/gif,image/webp,video/mp4,video/quicktime,video/webm,application/pdf"
                      multiple
                      style={{ display: "none" }}
                      onChange={handleFileUpload}
                    />
                    <button
                      onClick={() => fileInputRef.current?.click()}
                      disabled={uploading}
                      className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-dashed border-[rgba(255,255,255,0.08)] text-[11px] text-white/40 hover:text-white/60 hover:border-[rgba(255,255,255,0.15)] transition-colors disabled:opacity-40"
                    >
                      <Plus className="w-3 h-3" />
                      {uploading ? "Uploading..." : hasMedia ? "Add more media" : "Attach media"}
                    </button>
                    {uploadError && (
                      <p className="text-[10px] text-red-400 mt-2 text-center">{uploadError}</p>
                    )}
                  </div>
                </div>
              ) : (
                /* Assets tab */
                <>
                  {hasMedia ? (
                    <div className="flex-1 flex flex-col">
                      {/* Main preview */}
                      <div className="relative aspect-square bg-black/30 m-4 rounded-lg overflow-hidden border border-[rgba(255,255,255,0.06)]">
                        {isVideo(post.media_urls[mediaPreviewIndex]) ? (
                          <video
                            src={post.media_urls[mediaPreviewIndex]}
                            controls
                            className="w-full h-full object-contain"
                          />
                        ) : isPdf(post.media_urls[mediaPreviewIndex]) ? (
                          <div className="w-full h-full flex flex-col items-center justify-center gap-2">
                            <FileText className="w-10 h-10 text-[#DA4E24]/60" />
                            <span className="text-[11px] text-white/60">PDF Document</span>
                            <a
                              href={post.media_urls[mediaPreviewIndex]}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-[10px] text-[#DA4E24] hover:underline"
                            >
                              Open in new tab
                            </a>
                          </div>
                        ) : (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={post.media_urls[mediaPreviewIndex]}
                            alt=""
                            className="w-full h-full object-contain"
                          />
                        )}

                        {/* Navigation arrows */}
                        {post.media_urls.length > 1 && (
                          <>
                            {mediaPreviewIndex > 0 && (
                              <button
                                onClick={() => setMediaPreviewIndex((i) => i - 1)}
                                className="absolute left-1.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-black/60 backdrop-blur-sm flex items-center justify-center hover:bg-black/80 transition-colors"
                              >
                                <ChevronLeft className="w-4 h-4 text-white" />
                              </button>
                            )}
                            {mediaPreviewIndex < post.media_urls.length - 1 && (
                              <button
                                onClick={() => setMediaPreviewIndex((i) => i + 1)}
                                className="absolute right-1.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-black/60 backdrop-blur-sm flex items-center justify-center hover:bg-black/80 transition-colors"
                              >
                                <ChevronRight className="w-4 h-4 text-white" />
                              </button>
                            )}
                          </>
                        )}

                        {post.media_urls.length > 1 && (
                          <div className="absolute bottom-2 right-2 px-2 py-0.5 rounded bg-black/60 backdrop-blur-sm text-[10px] text-white/70">
                            {mediaPreviewIndex + 1} / {post.media_urls.length}
                          </div>
                        )}
                      </div>

                      {/* Thumbnails */}
                      {post.media_urls.length > 1 && (
                        <div className="px-4 pb-3 flex items-center gap-1.5 flex-wrap">
                          {post.media_urls.map((url, i) => (
                            <button
                              key={i}
                              onClick={() => setMediaPreviewIndex(i)}
                              className={cn(
                                "w-12 h-12 rounded-md overflow-hidden border transition-all",
                                i === mediaPreviewIndex
                                  ? "border-[#DA4E24] ring-1 ring-[#DA4E24]/30"
                                  : "border-[rgba(255,255,255,0.06)] hover:border-[rgba(255,255,255,0.15)]",
                              )}
                            >
                              {isVideo(url) ? (
                                <div className="w-full h-full bg-black/30 flex items-center justify-center">
                                  <Film className="w-4 h-4 text-white/40" />
                                </div>
                              ) : isPdf(url) ? (
                                <div className="w-full h-full bg-black/30 flex items-center justify-center">
                                  <FileText className="w-4 h-4 text-white/40" />
                                </div>
                              ) : (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img src={url} alt="" className="w-full h-full object-cover" />
                              )}
                            </button>
                          ))}
                        </div>
                      )}

                      {/* Add more media */}
                      <div className="px-4 pb-4 mt-auto">
                        <input
                          ref={fileInputRef}
                          type="file"
                          accept="image/jpeg,image/png,image/gif,image/webp,video/mp4,video/quicktime,video/webm,application/pdf"
                          multiple
                          style={{ display: "none" }}
                          onChange={handleFileUpload}
                        />
                        <button
                          onClick={() => fileInputRef.current?.click()}
                          disabled={uploading}
                          className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-dashed border-[rgba(255,255,255,0.1)] text-[11px] text-white/50 hover:text-white/70 hover:border-[rgba(255,255,255,0.2)] transition-colors disabled:opacity-40"
                        >
                          <Plus className="w-3 h-3" />
                          {uploading ? "Uploading..." : "Add more files"}
                        </button>
                        {uploadError && (
                          <p className="text-[10px] text-red-400 mt-2 text-center">{uploadError}</p>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="flex-1 flex flex-col items-center justify-center gap-3 p-6">
                      <div className="w-14 h-14 rounded-2xl bg-[rgba(255,255,255,0.03)] border border-[rgba(255,255,255,0.06)] flex items-center justify-center">
                        <ImageIcon className="w-6 h-6 text-[rgba(255,255,255,0.15)]" />
                      </div>
                      <div className="text-center">
                        <p className="text-xs text-white/40">No media attached</p>
                        <p className="text-[10px] text-white/25 mt-1">Images, videos, or PDFs</p>
                      </div>
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/jpeg,image/png,image/gif,image/webp,video/mp4,video/quicktime,video/webm,application/pdf"
                        multiple
                        style={{ display: "none" }}
                        onChange={handleFileUpload}
                      />
                      <button
                        onClick={() => fileInputRef.current?.click()}
                        disabled={uploading}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-dashed border-[rgba(255,255,255,0.1)] text-[11px] text-white/50 hover:text-white/70 hover:border-[rgba(255,255,255,0.2)] transition-colors disabled:opacity-40"
                      >
                        <Plus className="w-3 h-3" />
                        {uploading ? "Uploading..." : "Upload files"}
                      </button>
                      {uploadError && (
                        <p className="text-[10px] text-red-400 mt-2">{uploadError}</p>
                      )}
                    </div>
                  )}
                </>
              )}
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
                      : "bg-white/5 text-white/70 hover:text-white/90",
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
