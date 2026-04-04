"use client";

import { useState, useMemo } from "react";
import { SocialPost } from "@/lib/supabase";
import { cn } from "@/lib/utils";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";

type Props = {
  posts: SocialPost[];
  onNewPost: (date?: Date) => void;
  onViewPost: (post: SocialPost) => void;
};

const STATUS_COLORS: Record<string, string> = {
  draft: "bg-white/10 text-white/80",
  scheduled: "bg-blue-500/20 text-blue-400",
  publishing: "bg-yellow-500/20 text-yellow-400",
  published: "bg-emerald-500/20 text-emerald-400",
  failed: "bg-red-500/20 text-red-400",
  cancelled: "bg-white/5 text-white/60",
};

export default function ContentCalendarView({ posts, onNewPost, onViewPost }: Props) {
  const [currentDate, setCurrentDate] = useState(new Date());

  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();
  const firstDay = new Date(year, month, 1);
  const lastDay = new Date(year, month + 1, 0);
  const startDay = firstDay.getDay();
  const daysInMonth = lastDay.getDate();
  const today = new Date();

  const monthName = currentDate.toLocaleString("en-US", { month: "long", year: "numeric" });

  const postsByDay = useMemo(() => {
    const map: Record<number, SocialPost[]> = {};
    posts.forEach((p) => {
      const d = p.scheduled_at ? new Date(p.scheduled_at) : new Date(p.created_at);
      if (d.getFullYear() === year && d.getMonth() === month) {
        const day = d.getDate();
        if (!map[day]) map[day] = [];
        map[day].push(p);
      }
    });
    return map;
  }, [posts, year, month]);

  const days = [];
  for (let i = 0; i < startDay; i++) {
    days.push(
      <div key={`e-${i}`} className="min-h-[100px] border border-[rgba(255,255,255,0.04)] rounded-lg bg-[rgba(255,255,255,0.01)]" />,
    );
  }

  for (let d = 1; d <= daysInMonth; d++) {
    const dayPosts = postsByDay[d] || [];
    const isToday = today.getFullYear() === year && today.getMonth() === month && today.getDate() === d;

    days.push(
      <div
        key={d}
        className={cn(
          "min-h-[100px] border rounded-lg p-2.5 transition-colors group cursor-pointer hover:border-[rgba(255,255,255,0.12)]",
          isToday ? "border-[#DA4E24]/40 bg-[#DA4E24]/5" : "border-[rgba(255,255,255,0.06)] bg-[rgba(255,255,255,0.02)]",
        )}
        onClick={() => {
          const clickDate = new Date(year, month, d, 10, 0);
          onNewPost(clickDate);
        }}
      >
        <div className="flex items-center justify-between mb-2">
          <span
            className={cn(
              "text-xs font-medium w-6 h-6 flex items-center justify-center rounded-full shrink-0",
              isToday ? "bg-[#DA4E24] text-white" : "text-white/60",
            )}
          >
            {d}
          </span>
          <Plus className="w-3 h-3 text-white/20 opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
        </div>
        <div className="space-y-1">
          {dayPosts.slice(0, 3).map((p) => (
            <button
              key={p.id}
              onClick={(e) => {
                e.stopPropagation();
                onViewPost(p);
              }}
              className={cn(
                "w-full text-left px-2 py-1 rounded text-[10px] truncate font-medium transition-colors hover:brightness-110",
                STATUS_COLORS[p.status] || STATUS_COLORS.draft,
              )}
            >
              {p.plain_text?.slice(0, 35) || p.title || "Untitled"}
            </button>
          ))}
          {dayPosts.length > 3 && (
            <span className="text-[10px] text-[rgba(255,255,255,0.40)] pl-2">+{dayPosts.length - 3}</span>
          )}
        </div>
      </div>,
    );
  }

  return (
    <div className="flex flex-col h-full overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-5 py-3 shrink-0">
        <div className="flex items-center gap-3">
          <button
            onClick={() => setCurrentDate(new Date(year, month - 1, 1))}
            className="p-1.5 rounded-lg hover:bg-white/5 text-white/70 hover:text-white transition-colors"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <h3 className="text-sm font-heading font-semibold text-white min-w-[160px] text-center">
            {monthName}
          </h3>
          <button
            onClick={() => setCurrentDate(new Date(year, month + 1, 1))}
            className="p-1.5 rounded-lg hover:bg-white/5 text-white/70 hover:text-white transition-colors"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
        <button
          onClick={() => setCurrentDate(new Date())}
          className="text-xs text-[rgba(255,255,255,0.50)] hover:text-white transition-colors"
        >
          Today
        </button>
      </div>

      {/* Day headers */}
      <div className="grid grid-cols-7 gap-1.5 px-5 shrink-0">
        {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
          <div key={d} className="text-[10px] font-heading font-semibold uppercase tracking-wider text-[rgba(255,255,255,0.40)] text-center py-1.5">
            {d}
          </div>
        ))}
      </div>

      {/* Calendar grid — scrollable */}
      <div className="flex-1 overflow-y-auto px-5 pb-4">
        <div className="grid grid-cols-7 gap-1.5">
          {days}
        </div>
      </div>

      {/* Legend */}
      <div className="flex items-center gap-4 px-5 py-2.5 border-t border-[rgba(255,255,255,0.06)] shrink-0">
        {[
          { label: "Draft", color: "bg-white/10" },
          { label: "Scheduled", color: "bg-blue-500/20" },
          { label: "Published", color: "bg-emerald-500/20" },
          { label: "Failed", color: "bg-red-500/20" },
        ].map((s) => (
          <div key={s.label} className="flex items-center gap-1.5">
            <span className={cn("w-2 h-2 rounded-full", s.color)} />
            <span className="text-[10px] text-[rgba(255,255,255,0.50)]">{s.label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
