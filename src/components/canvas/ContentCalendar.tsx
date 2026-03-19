"use client";

import { motion } from "framer-motion";
import { cn } from "@/lib/utils";
import {
  Linkedin,
  Twitter,
  Instagram,
  FileText,
  Calendar,
  Lightbulb,
} from "lucide-react";

interface CalendarPost {
  platform: "linkedin" | "twitter" | "instagram" | "blog";
  title: string;
  status: "draft" | "scheduled" | "published";
  time?: string;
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

const PLATFORM: Record<
  string,
  { icon: React.ReactNode; color: string; label: string }
> = {
  linkedin: {
    icon: <Linkedin className="w-3.5 h-3.5" />,
    color: "#0A66C2",
    label: "LinkedIn",
  },
  twitter: {
    icon: <Twitter className="w-3.5 h-3.5" />,
    color: "#1DA1F2",
    label: "Twitter",
  },
  instagram: {
    icon: <Instagram className="w-3.5 h-3.5" />,
    color: "#E4405F",
    label: "Instagram",
  },
  blog: {
    icon: <FileText className="w-3.5 h-3.5" />,
    color: "#DA4E24",
    label: "Blog",
  },
};

const STATUS: Record<string, { dot: string; label: string }> = {
  draft: { dot: "bg-gray-400/60", label: "Draft" },
  scheduled: { dot: "bg-sky-400", label: "Scheduled" },
  published: { dot: "bg-emerald-400", label: "Published" },
};

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export default function ContentCalendar({
  week_start,
  days,
  insights,
}: ContentCalendarProps) {
  const padded = [...days];
  while (padded.length < 7) padded.push({ date: "", posts: [] });

  const totalPosts = days.reduce((sum, d) => sum + d.posts.length, 0);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.4 }}
      className="space-y-5"
    >
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#DA4E24]/20 to-[#DA4E24]/5 border border-[#DA4E24]/20 flex items-center justify-center">
            <Calendar className="w-4.5 h-4.5 text-[#DA4E24]" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-white/90">
              Content Calendar
            </h3>
            <p className="text-[10px] text-white/30 mt-0.5">
              Week of {week_start} &middot; {totalPosts} post
              {totalPosts !== 1 ? "s" : ""}
            </p>
          </div>
        </div>

        {/* Legend */}
        <div className="flex items-center gap-3">
          {Object.entries(STATUS).map(([key, val]) => (
            <div key={key} className="flex items-center gap-1.5">
              <div className={cn("w-1.5 h-1.5 rounded-full", val.dot)} />
              <span className="text-[9px] text-white/25 font-medium uppercase tracking-wider">
                {val.label}
              </span>
            </div>
          ))}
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
                dateStr === new Date().toLocaleDateString("en-US", { month: "short", day: "numeric" });

              return (
                <motion.div
                  key={day}
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.03, duration: 0.3 }}
                  className={cn(
                    "text-center py-2.5 rounded-xl transition-colors",
                    isToday
                      ? "bg-[#DA4E24]/10 border border-[#DA4E24]/20"
                      : "border border-transparent"
                  )}
                >
                  <span
                    className={cn(
                      "text-[10px] font-bold uppercase tracking-[0.15em]",
                      isToday ? "text-[#DA4E24]" : "text-white/30"
                    )}
                  >
                    {day}
                  </span>
                  {dateStr && (
                    <p
                      className={cn(
                        "text-[10px] mt-1 font-medium",
                        isToday ? "text-[#DA4E24]/70" : "text-white/15"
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
                  transition={{ delay: di * 0.05, duration: 0.35 }}
                  className={cn(
                    "rounded-xl border min-h-[150px] p-2.5 space-y-2 transition-all duration-200",
                    hasPosts
                      ? "border-white/[0.06] bg-gradient-to-b from-white/[0.02] to-transparent hover:border-white/[0.1]"
                      : "border-white/[0.04] border-dashed bg-transparent"
                  )}
                >
                  {day.posts.map((post, pi) => {
                    const plat = PLATFORM[post.platform] || PLATFORM.blog;
                    const st = STATUS[post.status] || STATUS.draft;

                    return (
                      <motion.div
                        key={pi}
                        initial={{ opacity: 0, scale: 0.92 }}
                        animate={{ opacity: 1, scale: 1 }}
                        transition={{
                          delay: di * 0.05 + pi * 0.07,
                          duration: 0.3,
                        }}
                        className="rounded-lg border border-white/[0.06] p-3 space-y-2.5 hover:border-white/[0.14] hover:bg-white/[0.02] transition-all duration-200 cursor-default group"
                        style={{
                          borderLeftWidth: 3,
                          borderLeftColor: plat.color,
                        }}
                      >
                        {/* Post header: platform + time + status */}
                        <div className="flex items-center justify-between gap-1.5">
                          <div className="flex items-center gap-2">
                            <span
                              className="flex-shrink-0"
                              style={{ color: plat.color }}
                            >
                              {plat.icon}
                            </span>
                            {post.time && (
                              <span className="text-[9px] text-white/25 font-mono tracking-wide">
                                {post.time}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5">
                            <div
                              className={cn(
                                "w-1.5 h-1.5 rounded-full flex-shrink-0",
                                st.dot
                              )}
                            />
                          </div>
                        </div>

                        {/* Post title */}
                        <p className="text-[11px] text-white/60 font-medium leading-snug line-clamp-2 group-hover:text-white/80 transition-colors">
                          {post.title}
                        </p>
                      </motion.div>
                    );
                  })}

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
      {insights && insights.length > 0 && (
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.4, duration: 0.35 }}
          className="rounded-xl border border-amber-500/10 bg-gradient-to-r from-amber-500/[0.04] to-transparent p-4 space-y-2.5"
        >
          <div className="flex items-center gap-2">
            <Lightbulb className="w-3.5 h-3.5 text-amber-400/70" />
            <span className="text-[10px] font-bold uppercase tracking-[0.15em] text-amber-400/70">
              Insights
            </span>
          </div>
          <ul className="space-y-1.5">
            {insights.map((insight, i) => (
              <motion.li
                key={i}
                initial={{ opacity: 0, x: -6 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.45 + i * 0.06, duration: 0.25 }}
                className="text-[11px] text-white/40 leading-relaxed pl-5 relative before:content-[''] before:absolute before:left-1.5 before:top-[7px] before:w-1 before:h-1 before:rounded-full before:bg-amber-400/30"
              >
                {insight}
              </motion.li>
            ))}
          </ul>
        </motion.div>
      )}
    </motion.div>
  );
}
