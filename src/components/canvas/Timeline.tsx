"use client";

import { Circle } from "lucide-react";

interface TimelineEvent {
  date: string;
  title: string;
  description: string;
  icon?: string;
  color?: string;
}

interface TimelineProps {
  events: TimelineEvent[];
}

export default function Timeline({ events }: TimelineProps) {
  return (
    <div className="relative">
      {/* Vertical Line */}
      <div className="absolute left-[11px] top-2 bottom-2 w-px bg-white/[0.06]" />

      <div className="space-y-1">
        {events.map((event, i) => {
          const color = event.color || "#DA4E24";
          return (
            <div key={i} className="relative flex gap-4 py-3 group">
              {/* Dot */}
              <div className="relative z-10 flex-shrink-0 mt-0.5">
                <div
                  className="w-[22px] h-[22px] rounded-full flex items-center justify-center border-2"
                  style={{ borderColor: color, background: `${color}15` }}
                >
                  <Circle className="w-2 h-2" style={{ color, fill: color }} />
                </div>
              </div>

              {/* Content */}
              <div className="flex-1 rounded-lg border border-white/[0.04] p-3 group-hover:border-white/[0.08] transition-all group-hover:bg-white/[0.01]">
                <div className="flex items-center justify-between gap-3">
                  <h4 className="text-xs font-semibold text-white">{event.title}</h4>
                  <span className="text-[10px] text-white/25 font-mono flex-shrink-0">{event.date}</span>
                </div>
                <p className="text-[11px] text-white/40 mt-1 leading-relaxed">{event.description}</p>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
