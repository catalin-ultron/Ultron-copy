"use client";

import React, { useState, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import InsightsSection from "./shared/InsightsSection";
// tokens used by parent wrapper only


// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface SlideItem {
  label: string;
  type?: "do" | "dont";
}

interface Slide {
  id: string;
  heading: string;
  body?: string;
  layout: "title" | "do_dont" | "text" | "list" | "quote" | "cta";
  items?: SlideItem[];
  footnote?: string;
}

export interface CarouselProps {
  title: string;
  slides: Slide[];
  style?: "light" | "dark";
  branding?: { name?: string; handle?: string };
  insights?: string[];
  recommendations?: string[];
}

// ---------------------------------------------------------------------------
// Theme tokens
// ---------------------------------------------------------------------------

const themes = {
  light: {
    bg: "bg-[#F5F5F7]",
    text: "text-[#1A1A1A]",
    textMuted: "text-[#1A1A1A]/60",
    textFaint: "text-[#1A1A1A]/40",
    border: "border-[#1A1A1A]/10",
    surface: "bg-white",
    accent: "text-blue-600",
    accentBg: "bg-blue-600",
    doColor: "text-blue-600",
    doBg: "bg-blue-600",
    dontColor: "text-red-500",
    dontBg: "bg-red-500",
    dotActive: "bg-[#1A1A1A]",
    dotInactive: "bg-[#1A1A1A]/20",
    navBg: "bg-white/80 hover:bg-white",
    navText: "text-[#1A1A1A]/60",
  },
  dark: {
    bg: "bg-[#0A0A0A]",
    text: "text-white/90",
    textMuted: "text-white/60",
    textFaint: "text-white/40",
    border: "border-white/[0.08]",
    surface: "bg-white/[0.03]",
    accent: "text-[#DA4E24]",
    accentBg: "bg-[#DA4E24]",
    doColor: "text-blue-400",
    doBg: "bg-blue-400",
    dontColor: "text-red-400",
    dontBg: "bg-red-400",
    dotActive: "bg-white",
    dotInactive: "bg-white/20",
    navBg: "bg-white/[0.06] hover:bg-white/[0.10]",
    navText: "text-white/60",
  },
} as const;

// ---------------------------------------------------------------------------
// Slide animation variants
// ---------------------------------------------------------------------------

const slideVariants = {
  enter: (direction: number) => ({
    x: direction > 0 ? 300 : -300,
    opacity: 0,
  }),
  center: {
    x: 0,
    opacity: 1,
  },
  exit: (direction: number) => ({
    x: direction < 0 ? 300 : -300,
    opacity: 0,
  }),
};

// ---------------------------------------------------------------------------
// Slide layouts
// ---------------------------------------------------------------------------

function TitleLayout({
  slide,
  theme,
}: {
  slide: Slide;
  theme: (typeof themes)["dark"] | (typeof themes)["light"];
}) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center px-8 text-center">
      <h3 className={cn("text-2xl font-bold leading-tight", theme.text)}>
        {slide.heading}
      </h3>
      {slide.body && (
        <p className={cn("mt-4 text-sm leading-relaxed", theme.textMuted)}>
          {slide.body}
        </p>
      )}
    </div>
  );
}

function DoDontLayout({
  slide,
  theme,
}: {
  slide: Slide;
  theme: (typeof themes)["dark"] | (typeof themes)["light"];
}) {
  const donts = (slide.items ?? []).filter((i) => i.type === "dont");
  const dos = (slide.items ?? []).filter((i) => i.type === "do");

  return (
    <div className="flex flex-1 flex-col px-6">
      <h3 className={cn("mb-5 text-lg font-bold", theme.text)}>
        {slide.heading}
      </h3>
      {/* Don't section */}
      <div className="flex-1 space-y-2.5">
        {donts.map((item, i) => (
          <div key={i} className="flex items-start gap-3">
            <div
              className={cn(
                "mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full",
                theme.dontBg,
              )}
            >
              <span className="text-[10px] font-bold text-white">✗</span>
            </div>
            <span className={cn("text-[13px] leading-relaxed", theme.textMuted)}>
              {item.label}
            </span>
          </div>
        ))}
      </div>
      {/* Divider */}
      <div className={cn("my-4 border-t", theme.border)} />
      {/* Do section */}
      <div className="flex-1 space-y-2.5">
        {dos.map((item, i) => (
          <div key={i} className="flex items-start gap-3">
            <div
              className={cn(
                "mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full",
                theme.doBg,
              )}
            >
              <span className="text-[10px] font-bold text-white">✓</span>
            </div>
            <span className={cn("text-[13px] leading-relaxed", theme.textMuted)}>
              {item.label}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function TextLayout({
  slide,
  theme,
}: {
  slide: Slide;
  theme: (typeof themes)["dark"] | (typeof themes)["light"];
}) {
  return (
    <div className="flex flex-1 flex-col justify-center px-8">
      <h3 className={cn("mb-4 text-lg font-bold", theme.text)}>
        {slide.heading}
      </h3>
      {slide.body && (
        <p className={cn("text-[13px] leading-relaxed", theme.textMuted)}>
          {slide.body}
        </p>
      )}
    </div>
  );
}

function ListLayout({
  slide,
  theme,
}: {
  slide: Slide;
  theme: (typeof themes)["dark"] | (typeof themes)["light"];
}) {
  return (
    <div className="flex flex-1 flex-col px-8">
      <h3 className={cn("mb-5 text-lg font-bold", theme.text)}>
        {slide.heading}
      </h3>
      <div className="space-y-3">
        {(slide.items ?? []).map((item, i) => (
          <div key={i} className="flex items-start gap-3">
            <span
              className={cn(
                "mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold",
                theme.accentBg,
                "text-white",
              )}
            >
              {i + 1}
            </span>
            <span className={cn("text-[13px] leading-relaxed", theme.textMuted)}>
              {item.label}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function QuoteLayout({
  slide,
  theme,
}: {
  slide: Slide;
  theme: (typeof themes)["dark"] | (typeof themes)["light"];
}) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center px-8 text-center">
      <span className={cn("mb-4 text-4xl", theme.accent)}>&ldquo;</span>
      <p className={cn("text-lg font-medium italic leading-relaxed", theme.text)}>
        {slide.heading}
      </p>
      {slide.body && (
        <p className={cn("mt-4 text-xs", theme.textFaint)}>— {slide.body}</p>
      )}
    </div>
  );
}

function CtaLayout({
  slide,
  theme,
}: {
  slide: Slide;
  theme: (typeof themes)["dark"] | (typeof themes)["light"];
}) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center px-8 text-center">
      <h3 className={cn("text-xl font-bold", theme.text)}>{slide.heading}</h3>
      {slide.body && (
        <p className={cn("mt-3 text-sm", theme.textMuted)}>{slide.body}</p>
      )}
      {slide.footnote && (
        <div
          className={cn(
            "mt-6 rounded-full px-6 py-2.5 text-xs font-semibold text-white",
            theme.accentBg,
          )}
        >
          {slide.footnote}
        </div>
      )}
    </div>
  );
}

type ThemeType = (typeof themes)["dark"] | (typeof themes)["light"];

const layoutComponents: Record<
  Slide["layout"],
  React.FC<{ slide: Slide; theme: ThemeType }>
> = {
  title: TitleLayout,
  do_dont: DoDontLayout,
  text: TextLayout,
  list: ListLayout,
  quote: QuoteLayout,
  cta: CtaLayout,
};

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

export default function Carousel({
  title,
  slides,
  style = "dark",
  branding,
  insights,
  recommendations,
}: CarouselProps) {
  const safeSlides = slides ?? [];
  const [current, setCurrent] = useState(0);
  const [direction, setDirection] = useState(0);
  const theme = themes[style];

  const paginate = useCallback(
    (dir: number) => {
      setDirection(dir);
      setCurrent((prev) => {
        const next = prev + dir;
        if (next < 0) return safeSlides.length - 1;
        if (next >= safeSlides.length) return 0;
        return next;
      });
    },
    [safeSlides.length],
  );

  if (safeSlides.length === 0) {
    return (
      <div className="w-full">
        <h2 className="text-sm font-semibold text-white/90">{title}</h2>
        <div className="mt-4 flex items-center justify-center py-10">
          <span className="text-xs text-white/30">No slides</span>
        </div>
      </div>
    );
  }

  const currentSlide = safeSlides[current];
  const Layout = layoutComponents[currentSlide?.layout] ?? TextLayout;

  return (
    <div className="w-full">
      {/* Header */}
      <h2 className="mb-5 text-sm font-semibold text-white/90">{title}</h2>

      {/* Carousel card */}
      <div
        className={cn(
          "relative mx-auto overflow-hidden rounded-2xl border",
          theme.bg,
          theme.border,
        )}
        style={{ aspectRatio: "4 / 5", maxWidth: 400 }}
      >
        {/* Branding */}
        {branding && (branding.name || branding.handle) && (
          <div className="absolute left-5 top-5 z-10 flex items-center gap-2">
            <div
              className={cn(
                "flex h-6 w-6 items-center justify-center rounded-full text-[9px] font-bold text-white",
                theme.accentBg,
              )}
            >
              {(branding.name ?? "")[0] ?? ""}
            </div>
            {branding.handle && (
              <span className={cn("text-[10px] font-medium", theme.textFaint)}>
                {branding.handle}
              </span>
            )}
          </div>
        )}

        {/* Slide area */}
        <div className="relative flex h-full flex-col pt-14 pb-16">
          <AnimatePresence initial={false} custom={direction} mode="wait">
            <motion.div
              key={currentSlide?.id ?? current}
              custom={direction}
              variants={slideVariants}
              initial="enter"
              animate="center"
              exit="exit"
              transition={{ duration: 0.3, ease: "easeInOut" }}
              className="flex flex-1 flex-col"
            >
              <Layout slide={currentSlide} theme={theme} />
              {currentSlide?.footnote && currentSlide.layout !== "cta" && (
                <p className={cn("mt-auto px-8 pb-2 text-[10px]", theme.textFaint)}>
                  {currentSlide.footnote}
                </p>
              )}
            </motion.div>
          </AnimatePresence>
        </div>

        {/* Bottom bar: slide counter, dots, swipe hint */}
        <div className="absolute bottom-0 left-0 right-0 flex items-center justify-between px-5 pb-4">
          {/* Slide number */}
          <span className={cn("text-[11px] font-bold tabular-nums", theme.textFaint)}>
            {String(current + 1).padStart(2, "0")}
          </span>

          {/* Dot indicators */}
          <div className="flex items-center gap-1.5">
            {safeSlides.map((_, i) => (
              <button
                key={i}
                onClick={() => {
                  setDirection(i > current ? 1 : -1);
                  setCurrent(i);
                }}
                className={cn(
                  "h-1.5 rounded-full transition-all duration-200",
                  i === current
                    ? cn("w-4", theme.dotActive)
                    : cn("w-1.5", theme.dotInactive),
                )}
              />
            ))}
          </div>

          {/* Swipe hint on first slide */}
          {current === 0 ? (
            <span className={cn("text-[10px]", theme.textFaint)}>
              Swipe →
            </span>
          ) : (
            <span className="w-12" />
          )}
        </div>

        {/* Navigation arrows */}
        {safeSlides.length > 1 && (
          <>
            <button
              onClick={() => paginate(-1)}
              className={cn(
                "absolute left-2 top-1/2 z-10 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full backdrop-blur-sm transition-colors",
                theme.navBg,
                theme.navText,
              )}
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              onClick={() => paginate(1)}
              className={cn(
                "absolute right-2 top-1/2 z-10 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full backdrop-blur-sm transition-colors",
                theme.navBg,
                theme.navText,
              )}
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </>
        )}
      </div>

      <InsightsSection insights={insights || []} recommendations={recommendations} />
    </div>
  );
}
