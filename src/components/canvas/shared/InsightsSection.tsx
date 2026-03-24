"use client";

import React from "react";
import { motion } from "framer-motion";
import { Lightbulb, Zap } from "lucide-react";
import { tpl, text, brand } from "./tokens";

interface InsightsSectionProps {
  insights: string[];
  recommendations?: string[];
  delay?: number;
}

export default function InsightsSection({
  insights,
  recommendations,
  delay = 0.3,
}: InsightsSectionProps) {
  const hasInsights = insights && insights.length > 0;
  const hasRecommendations = recommendations && recommendations.length > 0;

  if (!hasInsights && !hasRecommendations) return null;

  // Recommendations section starts after insights finish animating
  const recDelay = hasInsights ? delay + 0.08 + insights.length * 0.05 + 0.1 : delay;

  return (
    <div className="mt-6 flex flex-col gap-3">
      {/* ── Key Insights ─────────────────────────────────── */}
      {hasInsights && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, ease: "easeOut", delay }}
          className={`${tpl.card} p-4`}
        >
          <div className={`mb-3 flex items-center gap-2 ${text.sectionLabel}`}>
            <Lightbulb className="h-3.5 w-3.5 text-white/50" />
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
                <Lightbulb className="mt-0.5 h-3.5 w-3.5 shrink-0 text-white/30" />
                <span className={text.body}>{insight}</span>
              </motion.li>
            ))}
          </ul>
        </motion.div>
      )}

      {/* ── Recommended Actions ──────────────────────────── */}
      {hasRecommendations && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, ease: "easeOut", delay: recDelay }}
          className={`rounded-xl border ${brand.border} ${brand.bg} p-4`}
        >
          <div className={`mb-3 flex items-center gap-2 text-xs font-semibold font-heading uppercase tracking-wider ${brand.text}`}>
            <Zap className={`h-3.5 w-3.5 ${brand.text}`} />
            Recommended Actions
          </div>
          <ul className="space-y-2">
            {recommendations.map((rec, i) => (
              <motion.li
                key={i}
                initial={{ opacity: 0, x: -6 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: recDelay + 0.08 + i * 0.05, duration: 0.3 }}
              >
                <button
                  type="button"
                  onClick={() => {
                    window.dispatchEvent(
                      new CustomEvent("ultron:recommendation-click", { detail: rec })
                    );
                  }}
                  className="group flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-white/[0.04]"
                >
                  <Zap className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${brand.text} opacity-50 transition-opacity group-hover:opacity-100`} />
                  <span className={`${text.body} transition-colors group-hover:text-white/90`}>{rec}</span>
                  <span className="ml-auto mt-0.5 shrink-0 text-[10px] text-white/0 transition-colors group-hover:text-white/30">Ask&nbsp;Ultron&nbsp;→</span>
                </button>
              </motion.li>
            ))}
          </ul>
        </motion.div>
      )}
    </div>
  );
}
