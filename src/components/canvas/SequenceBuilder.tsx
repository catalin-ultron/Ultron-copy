"use client";

import { motion } from "framer-motion";
import { cn } from "@/lib/utils";
import {
  Mail,
  Clock,
  ChevronRight,
  Send,
  FileEdit,
  Zap,
  Lightbulb,
} from "lucide-react";

interface SequenceStep {
  step: number;
  subject: string;
  preview: string;
  send_day: number;
  status?: "draft" | "active" | "sent";
}

interface SequenceBuilderProps {
  sequence_name: string;
  steps: SequenceStep[];
  insights?: string[];
}

const STEP_STATUS: Record<
  string,
  { color: string; bg: string; Icon: typeof Send; label: string }
> = {
  draft: {
    color: "#6b7280",
    bg: "from-gray-500/[0.04] to-transparent",
    Icon: FileEdit,
    label: "Draft",
  },
  active: {
    color: "#3b82f6",
    bg: "from-blue-500/[0.06] to-transparent",
    Icon: Zap,
    label: "Active",
  },
  sent: {
    color: "#22c55e",
    bg: "from-emerald-500/[0.06] to-transparent",
    Icon: Send,
    label: "Sent",
  },
};

export default function SequenceBuilder({
  sequence_name,
  steps,
  insights,
}: SequenceBuilderProps) {
  const totalDays = steps.length > 0 ? steps[steps.length - 1].send_day : 0;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.4 }}
      className="space-y-5"
    >
      {/* Header */}
      <div className="flex items-center gap-3">
        <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#DA4E24]/20 to-[#DA4E24]/5 border border-[#DA4E24]/20 flex items-center justify-center">
          <Mail className="w-4.5 h-4.5 text-[#DA4E24]" />
        </div>
        <div>
          <h3 className="text-sm font-bold text-white/90">{sequence_name}</h3>
          <p className="text-[10px] text-white/30 mt-0.5">
            {steps.length} step{steps.length !== 1 ? "s" : ""} &middot;{" "}
            {totalDays} day sequence
          </p>
        </div>
      </div>

      {/* Steps flow - centered, wrappable */}
      <div className="flex flex-wrap items-center justify-center gap-y-4 pb-2">
        {steps.map((step, i) => {
          const st = STEP_STATUS[step.status || "draft"];
          const dayGap =
            i < steps.length - 1
              ? steps[i + 1].send_day - step.send_day
              : 0;

          return (
            <div
              key={step.step}
              className="flex items-center flex-shrink-0"
            >
              {/* Step card */}
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  delay: i * 0.1,
                  duration: 0.35,
                  ease: [0.25, 0.46, 0.45, 0.94],
                }}
                className={cn(
                  "min-w-[260px] max-w-[280px] rounded-xl border border-white/[0.06] overflow-hidden",
                  "bg-gradient-to-br",
                  st.bg,
                  "hover:border-white/[0.14] hover:shadow-xl hover:shadow-black/20 transition-all duration-250 group"
                )}
                style={{ borderTopWidth: 3, borderTopColor: st.color }}
              >
                {/* Status header */}
                <div className="flex items-center justify-between px-4 py-3 border-b border-white/[0.04] bg-white/[0.01]">
                  <div className="flex items-center gap-2.5">
                    <div
                      className="w-6 h-6 rounded-lg flex items-center justify-center"
                      style={{ background: `${st.color}18` }}
                    >
                      <st.Icon
                        className="w-3 h-3"
                        style={{ color: st.color }}
                      />
                    </div>
                    <span
                      className="text-[10px] font-bold uppercase tracking-[0.15em]"
                      style={{ color: st.color }}
                    >
                      {st.label}
                    </span>
                  </div>
                  <span className="text-[10px] font-mono px-2.5 py-1 rounded-lg bg-white/[0.03] text-white/25 flex items-center gap-1.5 border border-white/[0.04]">
                    <Clock className="w-2.5 h-2.5" />
                    Day {step.send_day}
                  </span>
                </div>

                {/* Step content */}
                <div className="px-4 py-4 space-y-2">
                  <p className="text-[12px] font-semibold text-white/80 leading-snug group-hover:text-white/90 transition-colors">
                    {step.subject}
                  </p>
                  <p className="text-[11px] text-white/30 leading-relaxed line-clamp-3 group-hover:text-white/40 transition-colors">
                    {step.preview}
                  </p>
                </div>
              </motion.div>

              {/* Connector arrow with day gap */}
              {i < steps.length - 1 && (
                <motion.div
                  initial={{ opacity: 0, scaleX: 0 }}
                  animate={{ opacity: 1, scaleX: 1 }}
                  transition={{
                    delay: i * 0.1 + 0.08,
                    duration: 0.25,
                  }}
                  className="flex items-center px-3 flex-shrink-0"
                >
                  <div className="w-6 h-px bg-gradient-to-r from-white/[0.1] to-white/[0.06]" />
                  <div className="flex flex-col items-center mx-0.5">
                    <ChevronRight className="w-3.5 h-3.5 text-white/20" />
                    <span className="text-[8px] text-white/20 font-mono mt-0.5 whitespace-nowrap font-semibold">
                      +{dayGap}d
                    </span>
                  </div>
                  <div className="w-6 h-px bg-gradient-to-r from-white/[0.06] to-white/[0.1]" />
                </motion.div>
              )}
            </div>
          );
        })}
      </div>

      {/* Insights */}
      {insights && insights.length > 0 && (
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.4, duration: 0.35 }}
          className="rounded-xl border border-amber-500/10 bg-gradient-to-r from-amber-500/[0.04] to-transparent p-4 space-y-2.5"
        >
          <div className="flex items-center gap-2">
            <Lightbulb className="w-3.5 h-3.5 text-amber-400/70" />
            <span className="text-[10px] font-bold uppercase tracking-[0.15em] text-amber-400/70">
              Insights
            </span>
          </div>
          <ul className="space-y-1.5">
            {insights.map((insight, i) => (
              <motion.li
                key={i}
                initial={{ opacity: 0, x: -6 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.45 + i * 0.06, duration: 0.25 }}
                className="text-[11px] text-white/40 leading-relaxed pl-5 relative before:content-[''] before:absolute before:left-1.5 before:top-[7px] before:w-1 before:h-1 before:rounded-full before:bg-amber-400/30"
              >
                {insight}
              </motion.li>
            ))}
          </ul>
        </motion.div>
      )}
    </motion.div>
  );
}
