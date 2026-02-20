"use client";

import { useEffect, useRef } from "react";
import { formatRelativeTime } from "@/lib/utils";

interface ActivityEntry {
  id: string;
  description: string;
  created_at: string;
}

export function ActivityFeed({ activities }: { activities: ActivityEntry[] }) {
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [activities]);

  return (
    <div className="flex-1 flex flex-col rounded-xl border border-[rgba(255,255,255,0.08)] bg-[#0A0A0A] min-h-0">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-2.5 border-b border-[rgba(255,255,255,0.08)]">
        <div className="flex items-center gap-2">
          <div className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
          <span className="font-heading text-xs text-[rgba(255,255,255,0.4)] uppercase tracking-wider">
            Live Activity Feed
          </span>
        </div>
        <span className="font-heading text-[10px] text-[rgba(255,255,255,0.15)]">
          {activities.length} events
        </span>
      </div>

      {/* Feed */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto">
        <div className="p-3 space-y-1">
          {activities.map((activity) => (
            <div
              key={activity.id}
              className="group flex items-start gap-3 py-1.5 px-2 rounded-lg hover:bg-[rgba(255,255,255,0.02)] transition-colors"
            >
              <span className="font-heading text-[11px] text-[rgba(255,255,255,0.15)] shrink-0 tabular-nums pt-0.5">
                {formatRelativeTime(activity.created_at)}
              </span>
              <div className="flex-1 min-w-0">
                <span className="text-xs text-[rgba(255,255,255,0.7)]">{activity.description}</span>
              </div>
            </div>
          ))}

          {activities.length === 0 && (
            <div className="text-center py-8 text-[rgba(255,255,255,0.15)] font-heading text-xs">
              Waiting for activity...
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
