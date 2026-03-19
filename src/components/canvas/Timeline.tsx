"use client";

import { motion } from "framer-motion";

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
    <div className="relative pl-8">
      {/* Vertical line */}
      <div className="absolute left-[11px] top-3 bottom-3 w-px bg-gradient-to-b from-white/[0.08] via-white/[0.04] to-transparent" />

      <div className="space-y-1">
        {events.map((event, i) => {
          const color = event.color || "#DA4E24";
          return (
            <motion.div
              key={i}
              initial={{ opacity: 0, x: -15 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: i * 0.1 }}
              className="relative flex gap-5 py-3 group"
            >
              {/* Dot */}
              <div className="absolute -left-8 mt-1 z-10">
                <div className="relative">
                  <div
                    className="w-[22px] h-[22px] rounded-full flex items-center justify-center"
                    style={{ background: `${color}15`, border: `2px solid ${color}40` }}
                  >
                    <div className="w-2 h-2 rounded-full" style={{ background: color }} />
                  </div>
                  {/* Glow */}
                  <div
                    className="absolute inset-0 rounded-full blur-md opacity-0 group-hover:opacity-40 transition-opacity"
                    style={{ background: color }}
                  />
                </div>
              </div>

              {/* Content card */}
              <div className="flex-1 rounded-xl border border-white/[0.05] p-4 bg-gradient-to-r from-white/[0.02] to-transparent group-hover:border-white/[0.1] group-hover:shadow-lg group-hover:shadow-black/20 transition-all duration-200">
                <div className="flex items-start justify-between gap-3 mb-1.5">
                  <h4 className="text-[13px] font-semibold text-white group-hover:text-white transition-colors">{event.title}</h4>
                  <span className="text-[10px] text-white/20 font-mono flex-shrink-0 bg-white/[0.02] px-2 py-0.5 rounded-md border border-white/[0.04]">
                    {event.date}
                  </span>
                </div>
                <p className="text-[11px] text-white/35 leading-relaxed group-hover:text-white/45 transition-colors">{event.description}</p>
              </div>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}
