"use client";

import { motion } from "framer-motion";
import { cn } from "@/lib/utils";
import { Linkedin, Twitter, Instagram, FileText } from "lucide-react";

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
}

const PLATFORM: Record<string, { icon: React.ReactNode; color: string }> = {
  linkedin:  { icon: <Linkedin className="w-3 h-3" />, color: "#0A66C2" },
  twitter:   { icon: <Twitter className="w-3 h-3" />, color: "#1DA1F2" },
  instagram: { icon: <Instagram className="w-3 h-3" />, color: "#E4405F" },
  blog:      { icon: <FileText className="w-3 h-3" />, color: "#DA4E24" },
};

const STATUS: Record<string, { bg: string; text: string; label: string; dot: string }> = {
  draft:     { bg: "bg-white/[0.03]", text: "text-white/35", label: "Draft", dot: "bg-white/20" },
  scheduled: { bg: "bg-sky-500/[0.06]", text: "text-sky-400", label: "Scheduled", dot: "bg-sky-400" },
  published: { bg: "bg-emerald-500/[0.06]", text: "text-emerald-400", label: "Published", dot: "bg-emerald-400" },
};

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export default function ContentCalendar({ days }: ContentCalendarProps) {
  const padded = [...days];
  while (padded.length < 7) padded.push({ date: "", posts: [] });

  return (
    <div className="overflow-x-auto pb-1">
      <div className="min-w-[780px]">
        {/* Day headers */}
        <div className="grid grid-cols-7 gap-1.5 mb-2">
          {DAYS.map((day, i) => {
            const isToday = padded[i]?.date === "Mar 19";
            return (
              <div key={day} className={cn("text-center py-2 rounded-lg", isToday && "bg-[#DA4E24]/10")}>
                <span className={cn("text-[10px] font-bold uppercase tracking-widest", isToday ? "text-[#DA4E24]" : "text-white/30")}>{day}</span>
                {padded[i]?.date && (
                  <p className={cn("text-[10px] mt-0.5", isToday ? "text-[#DA4E24]/70" : "text-white/15")}>{padded[i].date}</p>
                )}
              </div>
            );
          })}
        </div>

        {/* Day cells */}
        <div className="grid grid-cols-7 gap-1.5">
          {padded.map((day, di) => (
            <motion.div
              key={di}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: di * 0.04 }}
              className={cn(
                "rounded-xl border min-h-[130px] p-2 space-y-1.5 transition-colors",
                day.posts.length > 0
                  ? "border-white/[0.06] bg-gradient-to-b from-white/[0.02] to-transparent"
                  : "border-white/[0.03] border-dashed"
              )}
            >
              {day.posts.map((post, pi) => {
                const plat = PLATFORM[post.platform] || PLATFORM.blog;
                const st = STATUS[post.status] || STATUS.draft;
                return (
                  <motion.div
                    key={pi}
                    initial={{ opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ delay: di * 0.04 + pi * 0.06 }}
                    className="rounded-lg border border-white/[0.06] p-2.5 space-y-2 hover:border-white/[0.12] transition-all cursor-default group"
                    style={{ borderLeftWidth: 2, borderLeftColor: plat.color }}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <div className="flex items-center gap-1.5">
                        <span style={{ color: plat.color }}>{plat.icon}</span>
                        {post.time && (
                          <span className="text-[9px] text-white/20 font-mono">{post.time}</span>
                        )}
                      </div>
                      <div className="flex items-center gap-1">
                        <div className={cn("w-1 h-1 rounded-full", st.dot)} />
                        <span className={cn("text-[8px] font-semibold uppercase tracking-wider", st.text)}>{st.label}</span>
                      </div>
                    </div>
                    <p className="text-[10px] text-white/60 font-medium leading-tight line-clamp-2 group-hover:text-white/80 transition-colors">
                      {post.title}
                    </p>
                  </motion.div>
                );
              })}
            </motion.div>
          ))}
        </div>
      </div>
    </div>
  );
}
