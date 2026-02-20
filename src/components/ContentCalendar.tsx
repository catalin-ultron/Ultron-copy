"use client";

import { useState } from "react";
import { Content } from "@/lib/supabase";
import { cn, getStatusColor } from "@/lib/utils";
import { ChevronLeft, ChevronRight, X } from "lucide-react";

type ContentCalendarProps = {
  content: Content[];
};

export default function ContentCalendar({ content }: ContentCalendarProps) {
  const [currentDate, setCurrentDate] = useState(new Date());
  const [selectedContent, setSelectedContent] = useState<Content | null>(null);

  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();

  const firstDay = new Date(year, month, 1);
  const lastDay = new Date(year, month + 1, 0);
  const startDay = firstDay.getDay();
  const daysInMonth = lastDay.getDate();

  const monthName = currentDate.toLocaleString("en-US", { month: "long", year: "numeric" });

  function prevMonth() {
    setCurrentDate(new Date(year, month - 1, 1));
  }

  function nextMonth() {
    setCurrentDate(new Date(year, month + 1, 1));
  }

  function getContentForDay(day: number): Content[] {
    return content.filter((c) => {
      const date = c.scheduled_date ? new Date(c.scheduled_date) : new Date(c.created_at);
      return (
        date.getFullYear() === year &&
        date.getMonth() === month &&
        date.getDate() === day
      );
    });
  }

  const platformColors: Record<string, string> = {
    linkedin: "bg-[rgba(255,255,255,0.06)] text-[rgba(255,255,255,0.6)] border-[rgba(255,255,255,0.1)]",
    twitter: "bg-[rgba(255,255,255,0.06)] text-[rgba(255,255,255,0.6)] border-[rgba(255,255,255,0.1)]",
    instagram: "bg-[rgba(255,255,255,0.06)] text-[rgba(255,255,255,0.6)] border-[rgba(255,255,255,0.1)]",
    substack: "bg-[rgba(255,255,255,0.06)] text-[rgba(255,255,255,0.6)] border-[rgba(255,255,255,0.1)]",
    blog: "bg-[rgba(255,255,255,0.06)] text-[rgba(255,255,255,0.6)] border-[rgba(255,255,255,0.1)]",
    email: "bg-[rgba(255,255,255,0.06)] text-[rgba(255,255,255,0.6)] border-[rgba(255,255,255,0.1)]",
  };

  const days = [];
  for (let i = 0; i < startDay; i++) {
    days.push(<div key={`empty-${i}`} className="h-24 border border-border/30 rounded-lg" />);
  }
  for (let d = 1; d <= daysInMonth; d++) {
    const dayContent = getContentForDay(d);
    const isToday =
      new Date().getDate() === d &&
      new Date().getMonth() === month &&
      new Date().getFullYear() === year;

    days.push(
      <div
        key={d}
        className={cn(
          "h-24 border border-border/30 rounded-lg p-1.5 overflow-hidden hover:border-border-light transition-colors",
          isToday && "border-primary/30 bg-primary/5"
        )}
      >
        <span
          className={cn(
            "text-xs font-medium",
            isToday ? "text-primary" : "text-text-tertiary"
          )}
        >
          {d}
        </span>
        <div className="mt-1 space-y-0.5">
          {dayContent.slice(0, 2).map((c) => (
            <button
              key={c.id}
              onClick={() => setSelectedContent(c)}
              className={cn(
                "w-full text-left px-1.5 py-0.5 rounded text-[10px] font-medium truncate border",
                platformColors[c.platform || ""] || "bg-surface text-text-secondary border-border"
              )}
            >
              {c.title || c.platform || "Untitled"}
            </button>
          ))}
          {dayContent.length > 2 && (
            <span className="text-[10px] text-text-tertiary pl-1">
              +{dayContent.length - 2} more
            </span>
          )}
        </div>
      </div>
    );
  }

  return (
    <>
      <div className="card p-4">
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-heading font-semibold text-text-primary">{monthName}</h3>
          <div className="flex items-center gap-1">
            <button onClick={prevMonth} className="btn-ghost p-1.5">
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button onClick={nextMonth} className="btn-ghost p-1.5">
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-7 gap-1 mb-1">
          {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day) => (
            <div key={day} className="text-center text-[10px] font-medium text-text-tertiary uppercase py-1">
              {day}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-1">{days}</div>
      </div>

      {/* Content preview modal */}
      {selectedContent && (
        <>
          <div className="fixed inset-0 bg-black/40 z-40" onClick={() => setSelectedContent(null)} />
          <div className="fixed right-0 top-0 bottom-0 w-full max-w-md bg-surface border-l border-border z-50 overflow-y-auto">
            <div className="p-6">
              <div className="flex items-start justify-between mb-6">
                <div>
                  <h2 className="text-lg font-heading font-semibold text-text-primary">
                    {selectedContent.title || "Untitled"}
                  </h2>
                  <div className="flex items-center gap-2 mt-2">
                    {selectedContent.platform && (
                      <span className={cn(
                        "badge border capitalize",
                        platformColors[selectedContent.platform] || "bg-surface text-text-secondary border-border"
                      )}>
                        {selectedContent.platform}
                      </span>
                    )}
                    {selectedContent.content_type && (
                      <span className="badge-neutral capitalize">{selectedContent.content_type}</span>
                    )}
                    <span className={`badge-${getStatusColor(selectedContent.status)}`}>
                      {selectedContent.status}
                    </span>
                  </div>
                </div>
                <button onClick={() => setSelectedContent(null)} className="p-1 text-text-tertiary hover:text-text-primary">
                  <X className="w-5 h-5" />
                </button>
              </div>

              {selectedContent.hook && (
                <div className="mb-4 p-3 rounded-lg bg-primary/5 border border-primary/10">
                  <p className="text-xs text-text-tertiary uppercase mb-1">Hook</p>
                  <p className="text-sm text-text-primary font-medium">{selectedContent.hook}</p>
                </div>
              )}

              {selectedContent.body && (
                <div className="mb-4">
                  <p className="text-xs text-text-tertiary uppercase mb-2">Content</p>
                  <div className="p-4 rounded-lg bg-background border border-border">
                    <p className="text-sm text-text-secondary whitespace-pre-wrap leading-relaxed">
                      {selectedContent.body}
                    </p>
                  </div>
                </div>
              )}

              {selectedContent.engagement_prediction && (
                <div className="flex items-center gap-2 mt-4">
                  <span className="text-xs text-text-tertiary">Engagement prediction:</span>
                  <span className={cn(
                    "badge capitalize",
                    selectedContent.engagement_prediction === "viral" ? "badge-success" :
                    selectedContent.engagement_prediction === "high" ? "badge-primary" :
                    selectedContent.engagement_prediction === "medium" ? "badge-warning" :
                    "badge-neutral"
                  )}>
                    {selectedContent.engagement_prediction}
                  </span>
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </>
  );
}
