"use client";

import { motion } from "framer-motion";
import { Lightbulb } from "lucide-react";
import { cn } from "@/lib/utils";

interface TimelineEvent {
  date: string;
  title: string;
  description: string;
  icon?: string;
  color?: string;
}

interface TimelineProps {
  events: TimelineEvent[];
  insights?: string[];
}

function InsightsSection({ insights }: { insights: string[] }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.3, duration: 0.4 }}
      className="mt-6 rounded-xl border border-amber-500/[0.08] bg-amber-500/[0.04] p-4"
    >
      <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-amber-400/70">
        <Lightbulb className="h-3.5 w-3.5" />
        Key Insights
      </div>
      <ul className="space-y-2.5">
        {insights.map((insight, i) => (
          <li key={i} className="flex items-start gap-2.5">
            <Lightbulb className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400/50" />
            <span className="text-sm leading-relaxed text-white/60">
              {insight}
            </span>
          </li>
        ))}
      </ul>
    </motion.div>
  );
}

export default function Timeline({ events, insights }: TimelineProps) {
  return (
    <div className="space-y-0">
      {/* Roadmap timeline */}
      <div className="relative pl-10">
        {/* Vertical connecting line */}
        <div className="absolute left-[10px] top-4 bottom-4 w-px bg-gradient-to-b from-white/[0.08] via-white/[0.06] to-transparent" />

        <div className="space-y-3">
          {events.map((event, i) => {
            const color = event.color || "#DA4E24";

            return (
              <motion.div
                key={i}
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{
                  delay: i * 0.1,
                  duration: 0.4,
                  ease: [0.25, 0.46, 0.45, 0.94],
                }}
                className="relative group"
              >
                {/* Dot on the line */}
                <div className="absolute -left-10 top-4 z-10">
                  <div className="relative flex items-center justify-center">
                    <div
                      className="w-[22px] h-[22px] rounded-full flex items-center justify-center transition-all duration-300"
                      style={{
                        background: `${color}15`,
                        border: `2px solid ${color}40`,
                      }}
                    >
                      <div
                        className="w-2 h-2 rounded-full"
                        style={{ background: color }}
                      />
                    </div>
                    {/* Glow on hover */}
                    <div
                      className="absolute inset-0 rounded-full blur-md opacity-0 group-hover:opacity-40 transition-opacity duration-300"
                      style={{ background: color }}
                    />
                  </div>
                </div>

                {/* Content card */}
                <div
                  className={cn(
                    "rounded-xl border border-white/[0.05] p-4",
                    "bg-gradient-to-r from-white/[0.03] to-transparent",
                    "group-hover:border-white/[0.1] group-hover:shadow-lg group-hover:shadow-black/20",
                    "transition-all duration-300"
                  )}
                >
                  <div className="flex items-start justify-between gap-3 mb-1.5">
                    <div className="flex items-center gap-2">
                      {event.icon && (
                        <span className="text-sm leading-none">{event.icon}</span>
                      )}
                      <h4 className="text-[13px] font-semibold text-white group-hover:text-white transition-colors">
                        {event.title}
                      </h4>
                    </div>
                    <span className="text-[10px] text-white/25 font-mono flex-shrink-0 bg-white/[0.03] px-2 py-0.5 rounded-md border border-white/[0.05]">
                      {event.date}
                    </span>
                  </div>
                  <p className="text-[12px] text-white/40 leading-relaxed group-hover:text-white/55 transition-colors">
                    {event.description}
                  </p>
                </div>
              </motion.div>
            );
          })}
        </div>
      </div>

      {/* Insights callout */}
      {insights && insights.length > 0 && (
        <InsightsSection insights={insights} />
      )}
    </div>
  );
}
