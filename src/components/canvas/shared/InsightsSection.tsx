"use client";

import React from "react";
import { motion } from "framer-motion";
import { Lightbulb } from "lucide-react";

interface InsightsSectionProps {
  insights: string[];
  delay?: number;
}

export default function InsightsSection({
  insights,
  delay = 0.3,
}: InsightsSectionProps) {
  if (!insights || insights.length === 0) return null;

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: "easeOut", delay }}
      className="mt-6 rounded-xl border border-amber-500/[0.08] bg-amber-500/[0.04] p-4"
    >
      <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-amber-400/70">
        <Lightbulb className="h-3.5 w-3.5" />
        Key Insights
      </div>
      <ul className="space-y-2.5">
        {insights.map((insight, i) => (
          <motion.li
            key={i}
            initial={{ opacity: 0, x: -6 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: delay + 0.08 + i * 0.05, duration: 0.3 }}
            className="flex items-start gap-2.5"
          >
            <Lightbulb className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400/50" />
            <span className="text-[13px] leading-relaxed text-white/60">
              {insight}
            </span>
          </motion.li>
        ))}
      </ul>
    </motion.div>
  );
}
