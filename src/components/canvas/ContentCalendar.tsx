"use client";

import React, { useState, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { cn } from "@/lib/utils";
import {
  Linkedin,
  Twitter,
  Instagram,
  FileText,
  Calendar,
  ChevronDown,
  Clock,
  CheckCircle2,
  Circle,
  Pencil,
} from "lucide-react";
import InsightsSection from "./shared/InsightsSection";
import { surface, brand, hoverCard } from "./shared/tokens";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface CalendarPost {
  platform: "linkedin" | "twitter" | "instagram" | "blog";
  title: string;
  status: "draft" | "scheduled" | "published";
  time?: string;
  preview?: string;
  hook?: string;
  cta?: string;
  hashtags?: string[];
  notes?: string;
}

interface CalendarDay {
  date: string;
  posts: CalendarPost[];
}

interface ContentCalendarProps {
  week_start: string;
  days: CalendarDay[];
  insights?: string[];
  recommendations?: string[];
}

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const PLATFORM: Record<
  string,
  { Icon: typeof Linkedin; label: string; color: string }
> = {
  linkedin: { Icon: Linkedin, label: "LinkedIn", color: "#0A66C2" },
  twitter: { Icon: Twitter, label: "Twitter", color: "#1DA1F2" },
  instagram: { Icon: Instagram, label: "Instagram", color: "#E4405F" },
  blog: { Icon: FileText, label: "Blog", color: "#DA4E24" },
};

const STATUS_CONFIG: Record<
  string,
  { Icon: typeof CheckCircle2; label: string; color: string; dotClass: string }
> = {
  published: {
    Icon: CheckCircle2,
    label: "Published",
    color: "#34d399",
    dotClass: "bg-emerald-400",
  },
  scheduled: {
    Icon: Clock,
    label: "Scheduled",
    color: "#DA4E24",
    dotClass: "bg-[#DA4E24]",
  },
  draft: {
    Icon: Pencil,
    label: "Draft",
    color: "rgba(255,255,255,0.60)",
    dotClass: "bg-white/60",
  },
};

// ---------------------------------------------------------------------------
// Sub-components
// ---------------------------------------------------------------------------

function PostRow({
  post,
  index,
}: {
  post: CalendarPost;
  index: number;
}) {
  const [expanded, setExpanded] = useState(false);
  const plat = PLATFORM[post.platform] || PLATFORM.blog;
  const st = STATUS_CONFIG[post.status] || STATUS_CONFIG.draft;
  const hasDetails =
    post.preview || post.hook || post.cta || post.notes || (post.hashtags && post.hashtags.length > 0);

  const toggle = useCallback(() => {
    if (hasDetails) setExpanded((prev) => !prev);
  }, [hasDetails]);

  return (
    <motion.div
      initial={{ opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.03, duration: 0.3 }}
      onClick={toggle}
      className={cn(
        "group rounded-xl border p-4",
        surface.subtle.border,
        "bg-gradient-to-r from-white/[0.02] to-transparent",
        hasDetails ? "cursor-pointer" : "cursor-default",
        hoverCard,
      )}
    >
      {/* Main row */}
      <div className="flex items-center gap-4">
        {/* Platform icon */}
        <div
          className="w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0"
          style={{ background: `${plat.color}15` }}
        >
          <plat.Icon className="w-4 h-4" style={{ color: plat.color }} />
        </div>

        {/* Title + platform label */}
        <div className="flex-1 min-w-0">
          <p className="text-[13px] font-medium text-white/80 leading-tight truncate group-hover:text-white transition-colors">
            {post.title}
          </p>
          <div className="flex items-center gap-2 mt-1">
            <span className="text-[10px] text-white/60">{plat.label}</span>
            {post.time && (
              <>
                <span className="text-[10px] text-white/10">at</span>
                <span className="text-[10px] text-white/60 font-mono">
                  {post.time}
                </span>
              </>
            )}
          </div>
        </div>

        {/* Status badge */}
        <div
          className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg flex-shrink-0"
          style={{ background: `${st.color}12` }}
        >
          <st.Icon className="w-3 h-3" style={{ color: st.color }} />
          <span
            className="text-[10px] font-bold uppercase tracking-wider"
            style={{ color: st.color }}
          >
            {st.label}
          </span>
        </div>

        {/* Expand indicator */}
        {hasDetails && (
          <motion.div
            animate={{ rotate: expanded ? 180 : 0 }}
            transition={{ duration: 0.15 }}
            className="flex-shrink-0"
          >
            <ChevronDown className="w-4 h-4 text-white/50" />
          </motion.div>
        )}
      </div>

      {/* Expandable detail section */}
      <AnimatePresence>
        {expanded && hasDetails && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
            className="overflow-hidden"
          >
            <div
              className={cn(
                "mt-3 ml-[52px] rounded-lg border px-4 py-3 space-y-2.5",
                surface.subtle.border,
                surface.subtle.bg,
              )}
            >
              {post.preview && (
                <div>
                  <span className="text-[9px] font-bold uppercase tracking-wider text-white/50">
                    Preview
                  </span>
                  <p className="text-[12px] text-white/50 leading-relaxed mt-0.5">
                    {post.preview}
                  </p>
                </div>
              )}
              {post.hook && (
                <div>
                  <span className="text-[9px] font-bold uppercase tracking-wider text-white/50">
                    Hook
                  </span>
                  <p className="text-[12px] text-white/60 font-medium leading-snug mt-0.5 italic">
                    &ldquo;{post.hook}&rdquo;
                  </p>
                </div>
              )}
              {post.cta && (
                <div className="flex items-center gap-2">
                  <span className="text-[9px] font-bold uppercase tracking-wider text-white/50">
                    CTA
                  </span>
                  <span className="text-[11px] text-white/50">{post.cta}</span>
                </div>
              )}
              {post.hashtags && post.hashtags.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {post.hashtags.map((tag) => (
                    <span
                      key={tag}
                      className={cn(
                        "text-[10px] px-2 py-0.5 rounded border font-medium",
                        surface.subtle.border,
                        "text-white/60",
                      )}
                    >
                      #{tag}
                    </span>
                  ))}
                </div>
              )}
              {post.notes && (
                <p className="text-[11px] text-white/60 leading-relaxed border-t border-white/[0.04] pt-2">
                  {post.notes}
                </p>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

export default function ContentCalendar({
  week_start,
  days,
  insights,
  recommendations,
}: ContentCalendarProps) {
  const safeDays = React.useMemo(() => days ?? [], [days]);
  const totalPosts = safeDays.reduce((sum, d) => sum + (d.posts?.length ?? 0), 0);

  // Status counts
  const statusCounts = React.useMemo(() => {
    const counts = { draft: 0, scheduled: 0, published: 0 };
    for (const day of safeDays) {
      for (const post of (day.posts ?? [])) {
        if (post.status in counts) counts[post.status]++;
      }
    }
    return counts;
  }, [safeDays]);

  // Platform counts
  const platformCounts = React.useMemo(() => {
    const counts: Record<string, number> = {};
    for (const day of safeDays) {
      for (const post of (day.posts ?? [])) {
        counts[post.platform] = (counts[post.platform] || 0) + 1;
      }
    }
    return counts;
  }, [safeDays]);

  // Track which days are expanded (all expanded by default)
  const [collapsedDays, setCollapsedDays] = useState<Set<number>>(new Set());

  const toggleDay = useCallback((dayIdx: number) => {
    setCollapsedDays((prev) => {
      const next = new Set(prev);
      if (next.has(dayIdx)) next.delete(dayIdx);
      else next.add(dayIdx);
      return next;
    });
  }, []);

  return (
    <div className="w-full space-y-5">
      {/* Summary header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div
            className={cn(
              "w-8 h-8 rounded-lg flex items-center justify-center",
              brand.iconBox,
            )}
          >
            <Calendar className="w-4 h-4 text-[#DA4E24]" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-white">
              Content Calendar
            </h2>
            <p className="text-[10px] text-white/60 mt-0.5">
              Week of {week_start}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-4">
          <span className="text-[10px] font-bold tabular-nums text-white/60">
            {totalPosts} posts
          </span>

          {/* Platform breakdown */}
          <div className="flex items-center gap-2.5">
            {Object.entries(platformCounts).map(([plat, count]) => {
              const p = PLATFORM[plat];
              if (!p) return null;
              return (
                <div key={plat} className="flex items-center gap-1">
                  <p.Icon
                    className="w-3 h-3 opacity-50"
                    style={{ color: p.color }}
                  />
                  <span className="text-[9px] font-bold tabular-nums text-white/60">
                    {count}
                  </span>
                </div>
              );
            })}
          </div>

          {/* Status legend */}
          <div className="flex items-center gap-3">
            {(["published", "scheduled", "draft"] as const).map((key) => {
              const cfg = STATUS_CONFIG[key];
              return (
                <div key={key} className="flex items-center gap-1">
                  <div className={cn("w-1.5 h-1.5 rounded-full", cfg.dotClass)} />
                  <span className="text-[9px] text-white/50 font-medium">
                    {statusCounts[key]}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Agenda view — grouped by day */}
      <div className="space-y-4">
        {safeDays.map((day, di) => {
          if ((day.posts?.length ?? 0) === 0) return null;
          const isCollapsed = collapsedDays.has(di);

          return (
            <motion.div
              key={di}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: di * 0.05, duration: 0.3 }}
            >
              {/* Day header */}
              <button
                onClick={() => toggleDay(di)}
                className="flex items-center gap-3 mb-2 w-full group/day"
              >
                <span className="text-[11px] font-bold text-white/50 uppercase tracking-wider">
                  {day.date}
                </span>
                <div className="flex-1 h-px bg-white/[0.04]" />
                <span className="text-[10px] text-white/50 tabular-nums">
                  {day.posts?.length ?? 0} post{(day.posts?.length ?? 0) !== 1 ? "s" : ""}
                </span>
                <motion.div
                  animate={{ rotate: isCollapsed ? -90 : 0 }}
                  transition={{ duration: 0.15 }}
                >
                  <ChevronDown className="w-3.5 h-3.5 text-white/50" />
                </motion.div>
              </button>

              {/* Posts */}
              <AnimatePresence>
                {!isCollapsed && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={{ duration: 0.2 }}
                    className="space-y-2 overflow-hidden"
                  >
                    {(day.posts ?? []).map((post, pi) => (
                      <PostRow
                        key={pi}
                        post={post}
                        index={di * 3 + pi}
                      />
                    ))}
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          );
        })}

        {/* Days with no posts summary */}
        {safeDays.filter((d) => (d.posts?.length ?? 0) === 0).length > 0 && (
          <div className="flex items-center gap-2 pt-2">
            <Circle className="w-3 h-3 text-white/10" />
            <span className="text-[10px] text-white/50">
              {safeDays.filter((d) => (d.posts?.length ?? 0) === 0).length} day
              {safeDays.filter((d) => (d.posts?.length ?? 0) === 0).length !== 1
                ? "s"
                : ""}{" "}
              with no content planned
            </span>
          </div>
        )}
      </div>

      <InsightsSection insights={insights || []} recommendations={recommendations} delay={0.3} />
    </div>
  );
}
