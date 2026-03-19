"use client";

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

const platformIcon: Record<string, React.ReactNode> = {
  linkedin: <Linkedin className="w-3 h-3" />,
  twitter: <Twitter className="w-3 h-3" />,
  instagram: <Instagram className="w-3 h-3" />,
  blog: <FileText className="w-3 h-3" />,
};

const platformColor: Record<string, string> = {
  linkedin: "#0A66C2",
  twitter: "#1DA1F2",
  instagram: "#E4405F",
  blog: "#DA4E24",
};

const statusBadge: Record<string, { class: string; label: string }> = {
  draft:     { class: "bg-white/[0.04] text-white/40 border-white/[0.08]", label: "Draft" },
  scheduled: { class: "bg-[rgba(0,152,243,0.08)] text-[#0098F3] border-[rgba(0,152,243,0.2)]", label: "Scheduled" },
  published: { class: "bg-[rgba(52,199,89,0.08)] text-[#34C759] border-[rgba(52,199,89,0.2)]", label: "Published" },
};

const DAYS_OF_WEEK = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export default function ContentCalendar({ days }: ContentCalendarProps) {
  // Pad to 7 days
  const paddedDays = [...days];
  while (paddedDays.length < 7) {
    paddedDays.push({ date: "", posts: [] });
  }

  return (
    <div className="overflow-x-auto">
      <div className="grid grid-cols-7 gap-1.5 min-w-[700px]">
        {/* Headers */}
        {DAYS_OF_WEEK.map((day, i) => (
          <div key={day} className="text-center pb-2">
            <span className="text-[10px] font-semibold text-white/40 uppercase tracking-wider">{day}</span>
            {paddedDays[i]?.date && (
              <p className="text-[10px] text-white/20 mt-0.5">{paddedDays[i].date}</p>
            )}
          </div>
        ))}

        {/* Day Cells */}
        {paddedDays.map((day, i) => (
          <div
            key={i}
            className={cn(
              "rounded-lg border border-white/[0.04] p-2 min-h-[120px] space-y-1.5",
              day.posts.length > 0 ? "bg-white/[0.01]" : "bg-transparent"
            )}
          >
            {day.posts.map((post, j) => {
              const color = platformColor[post.platform] || "#DA4E24";
              const badge = statusBadge[post.status] || statusBadge.draft;
              return (
                <div
                  key={j}
                  className="rounded-md border border-white/[0.06] p-2 space-y-1.5 hover:border-white/[0.12] transition-all cursor-default"
                  style={{ borderLeftColor: color, borderLeftWidth: 2 }}
                >
                  <div className="flex items-center gap-1.5">
                    <span style={{ color }}>{platformIcon[post.platform]}</span>
                    {post.time && (
                      <span className="text-[9px] text-white/25 font-mono">{post.time}</span>
                    )}
                  </div>
                  <p className="text-[10px] text-white/70 font-medium line-clamp-2 leading-tight">{post.title}</p>
                  <span className={cn("text-[8px] px-1.5 py-0.5 rounded border inline-block", badge.class)}>
                    {badge.label}
                  </span>
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
