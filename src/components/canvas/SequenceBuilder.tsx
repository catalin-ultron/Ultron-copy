"use client";

import { cn } from "@/lib/utils";
import { Mail, Clock, ArrowRight } from "lucide-react";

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

const stepStatusStyle: Record<string, { dot: string; border: string }> = {
  draft:  { dot: "bg-white/30", border: "border-white/[0.06]" },
  active: { dot: "bg-[#0098F3] animate-pulse", border: "border-[rgba(0,152,243,0.2)]" },
  sent:   { dot: "bg-[#34C759]", border: "border-[rgba(52,199,89,0.15)]" },
};

export default function SequenceBuilder({ sequence_name, steps }: SequenceBuilderProps) {
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <Mail className="w-4 h-4 text-[#DA4E24]" />
        <h3 className="text-sm font-semibold text-white">{sequence_name}</h3>
        <span className="text-[10px] text-white/30 font-mono">{steps.length} steps</span>
      </div>

      <div className="flex items-stretch gap-0 overflow-x-auto pb-2">
        {steps.map((step, i) => {
          const st = stepStatusStyle[step.status || "draft"];
          return (
            <div key={step.step} className="flex items-stretch flex-shrink-0">
              {/* Step Card */}
              <div className={cn("w-[220px] rounded-xl border p-4 space-y-2.5 bg-white/[0.01]", st.border)}>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className={cn("w-2 h-2 rounded-full", st.dot)} />
                    <span className="text-[10px] font-semibold text-white/50 uppercase">Step {step.step}</span>
                  </div>
                  <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white/[0.04] text-white/30 border border-white/[0.06] flex items-center gap-1">
                    <Clock className="w-2.5 h-2.5" />
                    Day {step.send_day}
                  </span>
                </div>
                <div>
                  <p className="text-xs font-medium text-white truncate">{step.subject}</p>
                  <p className="text-[10px] text-white/35 mt-1 line-clamp-2 leading-relaxed">{step.preview}</p>
                </div>
              </div>

              {/* Connector */}
              {i < steps.length - 1 && (
                <div className="flex items-center px-2 flex-shrink-0">
                  <div className="flex items-center gap-1">
                    <div className="w-6 h-px bg-white/[0.1]" />
                    <div className="flex flex-col items-center gap-0.5">
                      <ArrowRight className="w-3 h-3 text-white/15" />
                      <span className="text-[8px] text-white/20 font-mono whitespace-nowrap">
                        +{steps[i + 1].send_day - step.send_day}d
                      </span>
                    </div>
                    <div className="w-6 h-px bg-white/[0.1]" />
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
