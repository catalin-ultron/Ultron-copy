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
}

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const PLATFORM: Record<
  string,
  { icon: React.ReactNode; label: string; color: string }
> = {
  linkedin: {
    icon: <Linkedin className="w-3.5 h-3.5" />,
    label: "LinkedIn",
    color: "#0A66C2",
  },
  twitter: {
    icon: <Twitter className="w-3.5 h-3.5" />,
    label: "Twitter",
    color: "#1DA1F2",
  },
  instagram: {
    icon: <Instagram className="w-3.5 h-3.5" />,
    label: "Instagram",
    color: "#E4405F",
  },
  blog: {
    icon: <FileText className="w-3.5 h-3.5" />,
    label: "Blog",
    color: "#DA4E24",
  },
};

const STATUS: Record<string, { dot: string; label: string }> = {
  draft: { dot: "bg-white/30", label: "Draft" },
  scheduled: { dot: "bg-[#DA4E24]", label: "Scheduled" },
  published: { dot: "bg-emerald-400", label: "Published" },
};

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

// ---------------------------------------------------------------------------
// Sub-components
// ---------------------------------------------------------------------------

function ExpandedPostDetail({ post }: { post: CalendarPost }) {
  const plat = PLATFORM[post.platform] || PLATFORM.blog;

  return (
    <motion.div
      initial={{ opacity: 0, height: 0 }}
      animate={{ opacity: 1, height: "auto" }}
      exit={{ opacity: 0, height: 0 }}
      transition={{ duration: 0.2, ease: "easeOut" }}
      className="overflow-hidden"
    >
      <div
        className={cn(
          "mt-1.5 rounded-lg border px-3 py-2.5 space-y-2",
          surface.subtle.border,
          surface.subtle.bg,
        )}
      >
        {/* Preview text */}
        {post.preview && (
          <div>
            <span className="text-[9px] font-bold uppercase tracking-wider text-white/20">
              Preview
            </span>
            <p className="text-[11px] text-white/50 leading-relaxed mt-0.5">
              {post.preview}
            </p>
          </div>
        )}

        {/* Hook */}
        {post.hook && (
          <div>
            <span className="text-[9px] font-bold uppercase tracking-wider text-white/20">
              Hook
            </span>
            <p className="text-[11px] text-white/60 font-medium leading-snug mt-0.5 italic">
              &ldquo;{post.hook}&rdquo;
            </p>
          </div>
        )}

        {/* CTA */}
        {post.cta && (
          <div className="flex items-center gap-2">
            <span className="text-[9px] font-bold uppercase tracking-wider text-white/20">
              CTA
            </span>
            <span className="text-[10px] text-white/50">{post.cta}</span>
          </div>
        )}

        {/* Hashtags */}
        {post.hashtags && post.hashtags.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {post.hashtags.map((tag) => (
              <span
                key={tag}
                className={cn(
                  "text-[9px] px-1.5 py-0.5 rounded border font-medium",
                  surface.subtle.border,
                  "text-white/30",
                )}
              >
                #{tag}
              </span>
            ))}
          </div>
        )}

        {/* Notes */}
        {post.notes && (
          <p className="text-[10px] text-white/25 leading-relaxed border-t border-white/[0.04] pt-1.5">
            {post.notes}
          </p>
        )}

        {/* Platform + time footer */}
        <div className="flex items-center justify-between pt-1 border-t border-white/[0.04]">
          <span className="text-[9px] text-white/20">
            {plat.label}
          </span>
          {post.time && (
            <span className="text-[9px] text-white/20 flex items-center gap-1">
              <Clock className="w-2.5 h-2.5" />
              {post.time}
            </span>
          )}
        </div>
      </div>
    </motion.div>
  );
}

function PostCard({
  post,
  dayIndex,
  postIndex,
}: {
  post: CalendarPost;
  dayIndex: number;
  postIndex: number;
}) {
  const [expanded, setExpanded] = useState(false);
  const plat = PLATFORM[post.platform] || PLATFORM.blog;
  const st = STATUS[post.status] || STATUS.draft;
  const hasDetails = post.preview || post.hook || post.cta || post.notes || (post.hashtags && post.hashtags.length > 0);

  const toggle = useCallback(() => {
    if (hasDetails) setExpanded((prev) => !prev);
  }, [hasDetails]);

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.92 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{
        delay: dayIndex * 0.04 + postIndex * 0.06,
        duration: 0.3,
      }}
      onClick={toggle}
      className={cn(
        "rounded-lg border p-3 space-y-1.5",
        surface.subtle.border,
        hasDetails ? "cursor-pointer" : "cursor-default",
        hoverCard,
      )}
      style={{
        borderLeftWidth: 3,
        borderLeftColor: plat.color,
      }}
    >
      {/* Post header: platform + time + status + expand */}
      <div className="flex items-center justify-between gap-1.5">
        <div className="flex items-center gap-2">
          <span className="flex-shrink-0" style={{ color: plat.color }}>
            {plat.icon}
          </span>
          {post.time && (
            <span className="text-[9px] text-white/25 font-mono tracking-wide">
              {post.time}
            </span>
          )}
        </div>
        <div className="flex items-center gap-1.5">
          <div className={cn("w-1.5 h-1.5 rounded-full flex-shrink-0", st.dot)} />
          {hasDetails && (
            <motion.div
              animate={{ rotate: expanded ? 180 : 0 }}
              transition={{ duration: 0.15 }}
            >
              <ChevronDown className="w-3 h-3 text-white/15" />
            </motion.div>
          )}
        </div>
      </div>

      {/* Post title */}
      <p className="text-[11px] text-white/60 font-medium leading-snug line-clamp-2">
        {post.title}
      </p>

      {/* Expandable detail section */}
      <AnimatePresence>
        {expanded && hasDetails && <ExpandedPostDetail post={post} />}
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
}: ContentCalendarProps) {
  const padded = [...days];
  while (padded.length < 7) padded.push({ date: "", posts: [] });

  const totalPosts = days.reduce((sum, d) => sum + d.posts.length, 0);

  // Status counts
  const statusCounts = React.useMemo(() => {
    const counts = { draft: 0, scheduled: 0, published: 0 };
    for (const day of days) {
      for (const post of day.posts) {
        if (post.status in counts) counts[post.status]++;
      }
    }
    return counts;
  }, [days]);

  // Platform counts
  const platformCounts = React.useMemo(() => {
    const counts: Record<string, number> = {};
    for (const day of days) {
      for (const post of day.posts) {
        counts[post.platform] = (counts[post.platform] || 0) + 1;
      }
    }
    return counts;
  }, [days]);

  return (
    <div className="w-full space-y-5">
      {/* Summary header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className={cn("w-8 h-8 rounded-lg flex items-center justify-center", brand.iconBox)}>
            <Calendar className="w-4 h-4 text-[#DA4E24]" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-white/90">
              Content Calendar
            </h2>
            <p className="text-[10px] text-white/25 mt-0.5">
              Week of {week_start}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-4">
          {/* Post count */}
          <span className="text-[10px] font-bold tabular-nums text-white/40">
            {totalPosts} post{totalPosts !== 1 ? "s" : ""}
          </span>

          {/* Platform breakdown */}
          <div className="flex items-center gap-2">
            {Object.entries(platformCounts).map(([plat, count]) => {
              const p = PLATFORM[plat];
              if (!p) return null;
              return (
                <div key={plat} className="flex items-center gap-1">
                  <span style={{ color: p.color }} className="opacity-60">
                    {p.icon}
                  </span>
                  <span className="text-[9px] font-bold tabular-nums text-white/25">
                    {count}
                  </span>
                </div>
              );
            })}
          </div>

          {/* Status legend */}
          <div className="flex items-center gap-2.5">
            {Object.entries(STATUS).map(([key, val]) => (
              <div key={key} className="flex items-center gap-1">
                <div className={cn("w-1.5 h-1.5 rounded-full", val.dot)} />
                <span className="text-[9px] text-white/20 font-medium">
                  {statusCounts[key as keyof typeof statusCounts] || 0}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Calendar Grid */}
      <div className="overflow-x-auto pb-1 -mx-1 px-1">
        <div className="min-w-[900px]">
          {/* Day headers */}
          <div className="grid grid-cols-7 gap-2 mb-2">
            {WEEKDAYS.map((day, i) => {
              const dateStr = padded[i]?.date || "";
              const isToday =
                dateStr.toLowerCase().includes("today") ||
                dateStr ===
                  new Date().toLocaleDateString("en-US", {
                    month: "short",
                    day: "numeric",
                  });

              return (
                <motion.div
                  key={day}
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.03, duration: 0.3 }}
                  className={cn(
                    "text-center py-2.5 rounded-xl transition-colors",
                    isToday
                      ? `${brand.bg} ${brand.border}`
                      : "border border-transparent",
                  )}
                >
                  <span
                    className={cn(
                      "text-[10px] font-bold uppercase tracking-[0.15em]",
                      isToday ? "text-[#DA4E24]" : "text-white/30",
                    )}
                  >
                    {day}
                  </span>
                  {dateStr && (
                    <p
                      className={cn(
                        "text-[10px] mt-1 font-medium",
                        isToday ? "text-[#DA4E24]/70" : "text-white/15",
                      )}
                    >
                      {dateStr}
                    </p>
                  )}
                </motion.div>
              );
            })}
          </div>

          {/* Day cells */}
          <div className="grid grid-cols-7 gap-2">
            {padded.map((day, di) => {
              const hasPosts = day.posts.length > 0;

              return (
                <motion.div
                  key={di}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: di * 0.04, duration: 0.35 }}
                  className={cn(
                    "rounded-xl border min-h-[150px] p-2.5 space-y-2 transition-all duration-200",
                    hasPosts
                      ? `${surface.subtle.border} bg-gradient-to-b from-white/[0.02] to-transparent hover:border-white/[0.10]`
                      : "border-white/[0.04] border-dashed bg-transparent",
                  )}
                >
                  {day.posts.map((post, pi) => (
                    <PostCard
                      key={pi}
                      post={post}
                      dayIndex={di}
                      postIndex={pi}
                    />
                  ))}

                  {/* Empty state */}
                  {!hasPosts && day.date && (
                    <div className="flex items-center justify-center h-full min-h-[100px]">
                      <span className="text-[10px] text-white/10 font-medium">
                        No posts
                      </span>
                    </div>
                  )}
                </motion.div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Insights */}
      <InsightsSection insights={insights || []} delay={0.4} />
    </div>
  );
}
