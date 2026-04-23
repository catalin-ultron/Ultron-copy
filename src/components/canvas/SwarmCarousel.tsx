"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Copy, Download, BookmarkPlus, Check } from "lucide-react";

// ---------------------------------------------------------------------------
// SwarmCarousel — renders an artifact returned by ultron-marketing-swarm.
//   - hook + caption shown above the slides
//   - slides rendered as iframes (swarm-hosted HTML) with PNG upgrade when studio
//     completes; constrained to chat width, edge-blurred, scroll-snap swipeable
//   - actions: copy caption, save to brain, download preview HTML, prev/next
// ---------------------------------------------------------------------------

export interface SwarmCarouselSlide {
  index: number;
  type?: string;
  html_preview_url: string;
  png_url?: string | null;
  excerpt?: string;
}

export interface SwarmCarouselPayload {
  id: string;
  kind: "carousel";
  title?: string;
  hook?: string;
  caption?: string;
  slide_count?: number;
  aspect_ratio?: string;       // e.g. "4:5"
  width?: number;
  height?: number;
  slides: SwarmCarouselSlide[];
  thumbnail_url?: string | null;
  preview_url?: string;
  r2_prefix?: string;
  format_id?: string | null;
  format_version?: number | null;
  created_at?: number;
  studio?: { job_id: string; status_url: string } | null;
}

interface Props {
  artifact: SwarmCarouselPayload;
  /** Hide the "Save to Brain" action (e.g. when rendering from within the Brain panel). */
  hideSave?: boolean;
  /** Invoked when the user taps "Save to Brain" successfully. */
  onSaved?: (id: string) => void;
}

function parseAspect(r?: string, w?: number, h?: number): number {
  if (w && h && h > 0) return w / h;
  if (!r) return 4 / 5;
  const [a, b] = r.split(":").map(Number);
  if (!a || !b) return 4 / 5;
  return a / b;
}

export default function SwarmCarousel({ artifact, hideSave, onSaved }: Props) {
  const railRef = useRef<HTMLDivElement | null>(null);
  const [active, setActive] = useState(0);
  const [copied, setCopied] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [captionExpanded, setCaptionExpanded] = useState(false);

  const aspect = useMemo(() => parseAspect(artifact.aspect_ratio, artifact.width, artifact.height), [artifact]);
  const slides = artifact.slides ?? [];

  // The generate_carousel tool already upserts into brain_artifacts server-side.
  // Fire the refresh event on mount so the Brain panel picks up the new row.
  useEffect(() => {
    try {
      window.dispatchEvent(new CustomEvent("ultron:brain-artifact-saved", { detail: { id: artifact.id } }));
    } catch { /* noop */ }
  }, [artifact.id]);

  // Update `active` as the user swipes — pick the slide closest to rail center.
  useEffect(() => {
    const rail = railRef.current;
    if (!rail) return;
    const onScroll = () => {
      const center = rail.scrollLeft + rail.clientWidth / 2;
      const cards = Array.from(rail.querySelectorAll<HTMLElement>("[data-slide]"));
      let bestIdx = 0;
      let bestDist = Infinity;
      for (const c of cards) {
        const mid = c.offsetLeft + c.offsetWidth / 2;
        const d = Math.abs(mid - center);
        if (d < bestDist) { bestDist = d; bestIdx = Number(c.dataset.slide); }
      }
      setActive(bestIdx);
    };
    rail.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    return () => rail.removeEventListener("scroll", onScroll);
  }, [slides.length]);

  const scrollTo = useCallback((idx: number) => {
    const rail = railRef.current;
    if (!rail) return;
    const card = rail.querySelector<HTMLElement>(`[data-slide="${idx}"]`);
    if (!card) return;
    const left = card.offsetLeft - (rail.clientWidth - card.offsetWidth) / 2;
    rail.scrollTo({ left, behavior: "smooth" });
  }, []);

  const onCopyCaption = useCallback(async () => {
    if (!artifact.caption) return;
    try {
      await navigator.clipboard.writeText(artifact.caption);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch { /* noop */ }
  }, [artifact.caption]);

  const onSave = useCallback(async () => {
    if (saving || saved) return;
    setSaving(true);
    try {
      const res = await fetch("/api/brain/artifacts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ artifact }),
      });
      if (res.ok) {
        setSaved(true);
        onSaved?.(artifact.id);
        // Tell the Brain panel to refresh its Files list so the new artifact appears.
        try {
          window.dispatchEvent(new CustomEvent("ultron:brain-artifact-saved", { detail: { id: artifact.id } }));
        } catch { /* noop */ }
      }
    } finally {
      setSaving(false);
    }
  }, [artifact, saving, saved, onSaved]);

  const prev = useCallback(() => scrollTo(Math.max(0, active - 1)), [active, scrollTo]);
  const next = useCallback(() => scrollTo(Math.min(slides.length - 1, active + 1)), [active, scrollTo, slides.length]);

  if (slides.length === 0) {
    return <div className="text-sm text-neutral-500 italic">(empty carousel)</div>;
  }

  return (
    <div className="swarm-carousel w-full my-3 rounded-2xl border border-white/10 bg-black/40 overflow-hidden">
      {/* Header: hook + caption */}
      {(artifact.hook || artifact.caption) && (
        <div className="px-5 pt-5 pb-3">
          {artifact.title && (
            <div className="text-[11px] uppercase tracking-[0.12em] text-neutral-500 mb-2">{artifact.title}</div>
          )}
          {artifact.hook && (
            <div className="text-[17px] leading-snug font-semibold text-neutral-100">{artifact.hook}</div>
          )}
          {artifact.caption && (
            <div className="mt-2">
              <div className={`text-[14px] leading-[1.55] text-neutral-300 whitespace-pre-wrap ${captionExpanded ? "" : "line-clamp-2"}`}>
                {artifact.caption}
              </div>
              {artifact.caption.length > 160 && (
                <button
                  type="button"
                  className="mt-1 text-[12px] text-neutral-400 hover:text-neutral-200 transition-colors"
                  onClick={() => setCaptionExpanded((x) => !x)}
                >
                  {captionExpanded ? "Show less" : "Show more"}
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* Slides rail with edge-blur mask */}
      <div className="relative">
        {active > 0 && (
          <button
            type="button"
            aria-label="Previous slide"
            onClick={prev}
            className="hidden md:flex items-center justify-center absolute left-2 top-1/2 -translate-y-1/2 z-10 w-9 h-9 rounded-full bg-black/70 border border-white/15 text-white hover:bg-black/90 transition-colors"
          >
            <ChevronLeft size={18} />
          </button>
        )}
        {active < slides.length - 1 && (
          <button
            type="button"
            aria-label="Next slide"
            onClick={next}
            className="hidden md:flex items-center justify-center absolute right-2 top-1/2 -translate-y-1/2 z-10 w-9 h-9 rounded-full bg-black/70 border border-white/15 text-white hover:bg-black/90 transition-colors"
          >
            <ChevronRight size={18} />
          </button>
        )}

        <div
          ref={railRef}
          className="swarm-carousel-rail flex gap-3 overflow-x-auto px-6 pb-5"
          style={{
            scrollSnapType: "x mandatory",
            scrollbarWidth: "none",
            WebkitMaskImage:
              "linear-gradient(90deg, transparent 0, #000 32px, #000 calc(100% - 32px), transparent 100%)",
            maskImage:
              "linear-gradient(90deg, transparent 0, #000 32px, #000 calc(100% - 32px), transparent 100%)",
          }}
        >
          <style>{`.swarm-carousel-rail::-webkit-scrollbar { display: none; }`}</style>
          {slides.map((s) => (
            <div
              key={s.index}
              data-slide={s.index}
              className="flex-none rounded-xl overflow-hidden bg-neutral-900 border border-white/10 shadow-[0_10px_40px_rgba(0,0,0,0.35)]"
              style={{
                // Slide is sized so it fits neatly inside the chat message, with aspect preserved.
                width: "min(72%, 420px)",
                aspectRatio: String(aspect),
                scrollSnapAlign: "center",
              }}
            >
              {s.png_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={s.png_url}
                  alt={`Slide ${s.index + 1}`}
                  className="w-full h-full object-cover"
                  loading="lazy"
                />
              ) : (
                <iframe
                  src={s.html_preview_url}
                  title={`Slide ${s.index + 1}`}
                  className="w-full h-full border-0 bg-white"
                  // The slide HTML is first-party (served by our swarm), so no sandbox needed — but keep
                  // referrerpolicy tight and prevent top navigation by restricting allow.
                  sandbox="allow-same-origin allow-scripts"
                  loading="lazy"
                />
              )}
            </div>
          ))}
        </div>

        {/* Dot indicator */}
        <div className="absolute left-0 right-0 bottom-1 flex items-center justify-center gap-1.5 pointer-events-none">
          {slides.map((s) => (
            <span
              key={s.index}
              className={`h-[5px] rounded-full transition-all ${active === s.index ? "w-5 bg-white/90" : "w-[5px] bg-white/30"}`}
            />
          ))}
        </div>
      </div>

      {/* Footer actions */}
      <div className="px-4 py-2.5 border-t border-white/10 flex items-center gap-2 flex-wrap">
        <button
          type="button"
          onClick={onCopyCaption}
          disabled={!artifact.caption}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-[12.5px] text-neutral-300 hover:text-white hover:bg-white/5 transition-colors disabled:opacity-40"
        >
          {copied ? <Check size={14} /> : <Copy size={14} />}
          {copied ? "Copied" : "Copy caption"}
        </button>

        {artifact.preview_url && (
          <a
            href={artifact.preview_url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-[12.5px] text-neutral-300 hover:text-white hover:bg-white/5 transition-colors"
          >
            <Download size={14} />
            Open full preview
          </a>
        )}

        {!hideSave && (
          <button
            type="button"
            onClick={onSave}
            disabled={saving || saved}
            className={`ml-auto inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-[12.5px] transition-colors ${
              saved
                ? "text-emerald-400 bg-emerald-500/10"
                : "text-neutral-300 hover:text-white hover:bg-white/5 disabled:opacity-40"
            }`}
          >
            {saved ? <Check size={14} /> : <BookmarkPlus size={14} />}
            {saved ? "Saved to Brain" : saving ? "Saving…" : "Save to Brain"}
          </button>
        )}
      </div>
    </div>
  );
}
