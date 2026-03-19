"use client";

import { motion } from "framer-motion";
import { cn } from "@/lib/utils";
import { Mail, Clock, ChevronRight, Send, FileEdit, Zap } from "lucide-react";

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
}

const STEP_STATUS: Record<string, { color: string; bg: string; Icon: typeof Send; label: string }> = {
  draft:  { color: "#6b7280", bg: "from-gray-500/5 to-transparent", Icon: FileEdit, label: "Draft" },
  active: { color: "#3b82f6", bg: "from-blue-500/8 to-transparent", Icon: Zap, label: "Active" },
  sent:   { color: "#22c55e", bg: "from-emerald-500/8 to-transparent", Icon: Send, label: "Sent" },
};

export default function SequenceBuilder({ sequence_name, steps }: SequenceBuilderProps) {
  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex items-center gap-3">
        <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-[#DA4E24]/20 to-[#DA4E24]/5 border border-[#DA4E24]/20 flex items-center justify-center">
          <Mail className="w-4 h-4 text-[#DA4E24]" />
        </div>
        <div>
          <h3 className="text-sm font-bold text-white">{sequence_name}</h3>
          <p className="text-[10px] text-white/30">{steps.length} steps &middot; {steps[steps.length - 1]?.send_day || 0} day sequence</p>
        </div>
      </div>

      {/* Steps flow */}
      <div className="flex items-stretch gap-0 overflow-x-auto pb-2">
        {steps.map((step, i) => {
          const st = STEP_STATUS[step.status || "draft"];
          return (
            <div key={step.step} className="flex items-stretch flex-shrink-0">
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.12 }}
                className={cn(
                  "w-[240px] rounded-xl border border-white/[0.06] overflow-hidden",
                  "bg-gradient-to-br", st.bg,
                  "hover:border-white/[0.12] hover:shadow-lg hover:shadow-black/20 transition-all duration-200"
                )}
              >
                {/* Step header */}
                <div className="flex items-center justify-between px-4 py-2.5 border-b border-white/[0.04] bg-white/[0.01]">
                  <div className="flex items-center gap-2">
                    <div className="w-5 h-5 rounded-md flex items-center justify-center" style={{ background: `${st.color}20` }}>
                      <st.Icon className="w-2.5 h-2.5" style={{ color: st.color }} />
                    </div>
                    <span className="text-[10px] font-bold uppercase tracking-wider" style={{ color: st.color }}>
                      {st.label}
                    </span>
                  </div>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded-md bg-white/[0.03] text-white/25 flex items-center gap-1 border border-white/[0.04]">
                    <Clock className="w-2.5 h-2.5" />
                    Day {step.send_day}
                  </span>
                </div>

                {/* Step content */}
                <div className="px-4 py-3.5 space-y-2">
                  <p className="text-xs font-semibold text-white/80 leading-tight">{step.subject}</p>
                  <p className="text-[10px] text-white/30 leading-relaxed line-clamp-3">{step.preview}</p>
                </div>
              </motion.div>

              {/* Connector */}
              {i < steps.length - 1 && (
                <div className="flex items-center px-3 flex-shrink-0">
                  <motion.div
                    initial={{ opacity: 0, scaleX: 0 }}
                    animate={{ opacity: 1, scaleX: 1 }}
                    transition={{ delay: i * 0.12 + 0.1 }}
                    className="flex items-center gap-0"
                  >
                    <div className="w-8 h-px bg-gradient-to-r from-white/[0.1] to-white/[0.06]" />
                    <div className="flex flex-col items-center">
                      <ChevronRight className="w-3.5 h-3.5 text-white/15" />
                      <span className="text-[8px] text-white/15 font-mono mt-0.5 whitespace-nowrap">
                        +{steps[i + 1].send_day - step.send_day}d
                      </span>
                    </div>
                    <div className="w-8 h-px bg-gradient-to-r from-white/[0.06] to-white/[0.1]" />
                  </motion.div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
