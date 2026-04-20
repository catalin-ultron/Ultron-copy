"use client";
import React, { useState } from "react";
import { Mail } from "lucide-react";

export interface SequenceBuilderData {
  senders: Array<{ id: string; email: string; name?: string }>;
  defaults?: {
    goal?: string;
    steps?: number;
    timeline?: string;
    tone?: string;
  };
}

interface SequenceBuilderCardProps {
  data: SequenceBuilderData;
}

interface ChipButtonProps {
  label: string;
  selected: boolean;
  onClick: () => void;
}

function ChipButton({ label, selected, onClick }: ChipButtonProps) {
  return (
    <button
      className={`px-2.5 py-1 rounded-md text-[11px] font-body border transition-colors ${
        selected
          ? "bg-white/10 border-white/20 text-white"
          : "border-white/[0.07] text-white/50 hover:text-white/80 hover:border-white/15"
      }`}
      onClick={onClick}
    >
      {label}
    </button>
  );
}

export default function SequenceBuilderCard({ data }: SequenceBuilderCardProps) {
  const [selectedSender, setSelectedSender] = useState(data.senders[0]?.email || "");
  const [selectedGoal, setSelectedGoal] = useState(data.defaults?.goal || "cold_outreach");
  const [selectedSteps, setSelectedSteps] = useState(data.defaults?.steps || 5);
  const [selectedTimeline, setSelectedTimeline] = useState(data.defaults?.timeline || "2_weeks");
  const [selectedTone, setSelectedTone] = useState(data.defaults?.tone || "professional");
  const [messageSource, setMessageSource] = useState<"generate" | "custom">("generate");
  const [customMessage, setCustomMessage] = useState("");

  function submit(overrides?: Partial<typeof defaultVals>) {
    const defaultVals = {
      sender: selectedSender,
      goal: selectedGoal,
      steps: selectedSteps,
      timeline: selectedTimeline,
      tone: selectedTone,
      messageSource,
      customMessage: messageSource === "custom" ? customMessage : "",
    };
    window.dispatchEvent(
      new CustomEvent("ultron:sequence-builder-submit", {
        detail: { ...defaultVals, ...overrides },
      })
    );
  }

  function handleDecideForMe() {
    const defaults = {
      sender: data.senders[0]?.email || "",
      goal: "cold_outreach",
      steps: 5,
      timeline: "2_weeks",
      tone: "professional",
      messageSource: "generate" as const,
      customMessage: "",
    };
    setSelectedSender(defaults.sender);
    setSelectedGoal(defaults.goal);
    setSelectedSteps(defaults.steps);
    setSelectedTimeline(defaults.timeline);
    setSelectedTone(defaults.tone);
    setMessageSource(defaults.messageSource);
    setCustomMessage("");
    window.dispatchEvent(
      new CustomEvent("ultron:sequence-builder-submit", { detail: defaults })
    );
  }

  return (
    <div className="bg-[#1e1e1e] rounded-xl border border-white/[0.08] p-4 max-w-sm">
      <div className="flex items-center gap-1.5 mb-4">
        <Mail className="w-4 h-4 text-white/60" />
        <span className="font-heading text-[13px] font-semibold text-white">Build Email Sequence</span>
      </div>

      <div className="flex flex-col gap-3">
        {/* Sender */}
        <div>
          <p className="text-[10px] font-heading uppercase tracking-wider text-white/50 mb-1.5">Sender</p>
          <select
            className="bg-[#141414] border border-white/[0.08] rounded-lg px-3 py-2 text-[12px] text-white w-full focus:outline-none focus:border-white/20"
            value={selectedSender}
            onChange={(e) => setSelectedSender(e.target.value)}
          >
            {data.senders.length > 0 ? (
              data.senders.map((s) => (
                <option key={s.email} value={s.email}>{s.name || s.email}</option>
              ))
            ) : (
              <option disabled value="">No verified senders — add one via Manage Domains</option>
            )}
          </select>
        </div>

        {/* Goal */}
        <div>
          <p className="text-[10px] font-heading uppercase tracking-wider text-white/50 mb-1.5">Goal</p>
          <div className="flex flex-wrap gap-1.5">
            {[
              { label: "Cold outreach", value: "cold_outreach" },
              { label: "Follow-up", value: "follow_up" },
              { label: "Nurture", value: "nurture" },
              { label: "Re-engage", value: "re_engage" },
            ].map((opt) => (
              <ChipButton
                key={opt.value}
                label={opt.label}
                selected={selectedGoal === opt.value}
                onClick={() => setSelectedGoal(opt.value)}
              />
            ))}
          </div>
        </div>

        {/* Steps + Timeline */}
        <div className="flex gap-4">
          <div className="flex-1">
            <p className="text-[10px] font-heading uppercase tracking-wider text-white/50 mb-1.5">Steps</p>
            <div className="flex gap-1.5">
              {[3, 5, 7].map((n) => (
                <ChipButton
                  key={n}
                  label={`${n}`}
                  selected={selectedSteps === n}
                  onClick={() => setSelectedSteps(n)}
                />
              ))}
            </div>
          </div>
          <div className="flex-1">
            <p className="text-[10px] font-heading uppercase tracking-wider text-white/50 mb-1.5">Timeline</p>
            <div className="flex gap-1.5">
              {[
                { label: "1wk", value: "1_week" },
                { label: "2wks", value: "2_weeks" },
                { label: "1mo", value: "1_month" },
              ].map((opt) => (
                <ChipButton
                  key={opt.value}
                  label={opt.label}
                  selected={selectedTimeline === opt.value}
                  onClick={() => setSelectedTimeline(opt.value)}
                />
              ))}
            </div>
          </div>
        </div>

        {/* Tone */}
        <div>
          <p className="text-[10px] font-heading uppercase tracking-wider text-white/50 mb-1.5">Tone</p>
          <div className="flex flex-wrap gap-1.5">
            {["Professional", "Direct", "Warm", "Casual"].map((t) => (
              <ChipButton
                key={t}
                label={t}
                selected={selectedTone === t.toLowerCase()}
                onClick={() => setSelectedTone(t.toLowerCase())}
              />
            ))}
          </div>
        </div>

        {/* Email content */}
        <div>
          <p className="text-[10px] font-heading uppercase tracking-wider text-white/50 mb-1.5">Email content</p>
          <div className="flex gap-2">
            <button
              className={`px-3 py-1.5 rounded-md text-[11px] font-body border transition-colors ${
                messageSource === "generate"
                  ? "bg-white/10 border-white/20 text-white"
                  : "border-white/[0.07] text-white/50 hover:text-white/80 hover:border-white/15"
              }`}
              onClick={() => setMessageSource("generate")}
            >
              Generate for me
            </button>
            <button
              className={`px-3 py-1.5 rounded-md text-[11px] font-body border transition-colors ${
                messageSource === "custom"
                  ? "bg-white/10 border-white/20 text-white"
                  : "border-white/[0.07] text-white/50 hover:text-white/80 hover:border-white/15"
              }`}
              onClick={() => setMessageSource("custom")}
            >
              I&apos;ll write it
            </button>
          </div>
          {messageSource === "custom" && (
            <textarea
              className="mt-2 h-24 bg-[#141414] border border-white/[0.08] rounded-lg px-3 py-2 text-[12px] text-white w-full resize-none focus:outline-none focus:border-white/20 placeholder:text-white/30"
              placeholder="Paste or write your outreach message here. Ultron will use this as the template for each step."
              value={customMessage}
              onChange={(e) => setCustomMessage(e.target.value)}
            />
          )}
        </div>
      </div>

      <button
        className="w-full py-2 rounded-lg bg-white/10 hover:bg-white/15 text-[12px] font-heading font-semibold text-white transition-colors mt-4"
        onClick={() => submit()}
      >
        Generate sequence
      </button>
      <button
        className="text-[11px] text-white/40 hover:text-white/60 underline cursor-pointer text-center mt-2 block w-full"
        onClick={handleDecideForMe}
      >
        Ultron, decide for me
      </button>
    </div>
  );
}
