"use client";
import React, { useRef, useState } from "react";
import { Mail, Users, User, Plus, Sparkles } from "lucide-react";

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
  title?: string;
}

function ChipButton({ label, selected, onClick, title }: ChipButtonProps) {
  return (
    <button
      title={title}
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

const MERGE_FIELDS: Array<{ label: string; field: string }> = [
  { label: "first name", field: "first_name" },
  { label: "company", field: "company" },
  { label: "title", field: "title" },
  { label: "industry", field: "industry" },
];

export default function SequenceBuilderCard({ data }: SequenceBuilderCardProps) {
  const firstSender = data.senders[0];
  const [primarySender, setPrimarySender] = useState(firstSender?.id || "");
  const [senderMode, setSenderMode] = useState<"primary" | "multi">("primary");
  const [multiSenderIds, setMultiSenderIds] = useState<string[]>(
    firstSender ? [firstSender.id] : []
  );
  const [selectedGoal, setSelectedGoal] = useState(data.defaults?.goal || "cold_outreach");
  const [selectedSteps, setSelectedSteps] = useState(data.defaults?.steps || 5);
  const [selectedTimeline, setSelectedTimeline] = useState(data.defaults?.timeline || "2_weeks");
  const [selectedTone, setSelectedTone] = useState(data.defaults?.tone || "professional");
  const [messageSource, setMessageSource] = useState<"generate" | "custom">("generate");
  const [customMessage, setCustomMessage] = useState("");
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  function senderIdToEmail(id: string): string {
    return data.senders.find((s) => s.id === id)?.email || "";
  }

  function toggleMultiSender(id: string) {
    setMultiSenderIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  function insertMergeTag(field: string) {
    const ta = textareaRef.current;
    if (!ta) return;
    const tag = `{{${field}}}`;
    const start = ta.selectionStart ?? customMessage.length;
    const end = ta.selectionEnd ?? customMessage.length;
    const next = customMessage.slice(0, start) + tag + customMessage.slice(end);
    setCustomMessage(next);
    requestAnimationFrame(() => {
      ta.focus();
      const pos = start + tag.length;
      ta.setSelectionRange(pos, pos);
    });
  }

  function buildPayload() {
    const primaryEmail = senderIdToEmail(primarySender);
    const rotationIds = senderMode === "multi"
      ? multiSenderIds.filter((id) => id !== primarySender)
      : [];
    const rotationEmails = rotationIds.map(senderIdToEmail).filter(Boolean);

    return {
      sender: primaryEmail,
      sender_id: primarySender,
      sender_ids: rotationIds,
      sender_emails: rotationEmails,
      goal: selectedGoal,
      steps: selectedSteps,
      timeline: selectedTimeline,
      tone: selectedTone,
      messageSource,
      customMessage: messageSource === "custom" ? customMessage : "",
    };
  }

  function submit() {
    window.dispatchEvent(
      new CustomEvent("ultron:sequence-builder-submit", { detail: buildPayload() })
    );
  }

  function handleDecideForMe() {
    if (firstSender) {
      setPrimarySender(firstSender.id);
      setMultiSenderIds([firstSender.id]);
    }
    setSenderMode("primary");
    setSelectedGoal("cold_outreach");
    setSelectedSteps(5);
    setSelectedTimeline("2_weeks");
    setSelectedTone("professional");
    setMessageSource("generate");
    setCustomMessage("");
    window.dispatchEvent(
      new CustomEvent("ultron:sequence-builder-submit", {
        detail: {
          sender: firstSender?.email || "",
          sender_id: firstSender?.id || "",
          sender_ids: [],
          sender_emails: [],
          goal: "cold_outreach",
          steps: 5,
          timeline: "2_weeks",
          tone: "professional",
          messageSource: "generate",
          customMessage: "",
        },
      })
    );
  }

  const hasSenders = data.senders.length > 0;
  const multiCount = senderMode === "multi" ? multiSenderIds.length : 1;

  return (
    <div className="bg-[#1e1e1e] rounded-xl border border-white/[0.08] p-4 w-full max-w-sm">
      <div className="flex items-center gap-1.5 mb-3.5">
        <Mail className="w-4 h-4 text-white/60" />
        <span className="font-heading text-[13px] font-semibold text-white">Build Email Sequence</span>
      </div>

      <div className="flex flex-col gap-3.5">
        {/* Sender */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <p className="text-[10px] font-heading uppercase tracking-wider text-white/50">Sender</p>
            <div className="flex gap-1">
              <button
                onClick={() => setSenderMode("primary")}
                className={`flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-body border transition-colors ${
                  senderMode === "primary"
                    ? "bg-white/10 border-white/20 text-white"
                    : "border-white/[0.07] text-white/40 hover:text-white/70"
                }`}
              >
                <User className="w-2.5 h-2.5" /> Primary
              </button>
              <button
                onClick={() => setSenderMode("multi")}
                disabled={data.senders.length < 2}
                title={data.senders.length < 2 ? "Add more verified senders to enable rotation" : undefined}
                className={`flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-body border transition-colors disabled:opacity-30 disabled:cursor-not-allowed ${
                  senderMode === "multi"
                    ? "bg-white/10 border-white/20 text-white"
                    : "border-white/[0.07] text-white/40 hover:text-white/70"
                }`}
              >
                <Users className="w-2.5 h-2.5" /> Multi
              </button>
            </div>
          </div>

          {!hasSenders ? (
            <div className="px-2.5 py-2 rounded-md border border-amber-500/20 bg-amber-500/5 text-[11px] font-body text-amber-300/80">
              No verified senders — add one via Manage Domains.
            </div>
          ) : senderMode === "primary" ? (
            <div className="flex flex-wrap gap-1.5">
              {data.senders.map((s) => (
                <ChipButton
                  key={s.id}
                  label={s.email}
                  selected={primarySender === s.id}
                  onClick={() => setPrimarySender(s.id)}
                />
              ))}
            </div>
          ) : (
            <>
              <p className="text-[10px] font-body text-white/35 mb-1.5">
                Rotation pool — cron picks one per lead (deterministic)
              </p>
              <div className="flex flex-wrap gap-1.5">
                {data.senders.map((s) => (
                  <ChipButton
                    key={s.id}
                    label={s.email}
                    selected={multiSenderIds.includes(s.id)}
                    onClick={() => toggleMultiSender(s.id)}
                  />
                ))}
              </div>
              <p className="text-[10px] font-body text-white/35 mt-1.5">
                {multiSenderIds.length} sender{multiSenderIds.length === 1 ? "" : "s"} in rotation
              </p>
            </>
          )}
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

        {/* Steps + Timeline + Tone (tight grid) */}
        <div className="grid grid-cols-[1fr_1.3fr] gap-x-3 gap-y-3">
          <div>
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
          <div>
            <p className="text-[10px] font-heading uppercase tracking-wider text-white/50 mb-1.5">Timeline</p>
            <div className="flex gap-1.5">
              {[
                { label: "1 wk", value: "1_week" },
                { label: "2 wks", value: "2_weeks" },
                { label: "1 mo", value: "1_month" },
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
          <div className="col-span-2">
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
        </div>

        {/* Email content source */}
        <div>
          <p className="text-[10px] font-heading uppercase tracking-wider text-white/50 mb-1.5">Email content</p>
          <div className="flex gap-1.5">
            <ChipButton
              label="Generate for me"
              selected={messageSource === "generate"}
              onClick={() => setMessageSource("generate")}
            />
            <ChipButton
              label="I'll write it"
              selected={messageSource === "custom"}
              onClick={() => setMessageSource("custom")}
            />
          </div>
          {messageSource === "custom" && (
            <div className="mt-2">
              <textarea
                ref={textareaRef}
                className="h-24 bg-[#141414] border border-white/[0.08] rounded-lg px-3 py-2 text-[12px] text-white w-full resize-none focus:outline-none focus:border-white/20 placeholder:text-white/30"
                placeholder="Paste or write your outreach message. Click a merge tag below to insert it at the cursor."
                value={customMessage}
                onChange={(e) => setCustomMessage(e.target.value)}
              />
              <div className="mt-1.5 flex items-center gap-1.5 flex-wrap">
                <span className="text-[9px] font-heading uppercase tracking-wider text-white/35">Insert:</span>
                {MERGE_FIELDS.map((m) => (
                  <button
                    key={m.field}
                    onClick={() => insertMergeTag(m.field)}
                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white/[0.04] border border-white/[0.07] hover:bg-white/[0.09] text-[10px] font-mono text-white/60 hover:text-white transition-colors"
                  >
                    <Plus className="w-2.5 h-2.5 opacity-60" />
                    {`{{${m.field}}}`}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      <button
        disabled={!hasSenders || (senderMode === "multi" && multiSenderIds.length === 0)}
        className="w-full py-2 rounded-lg bg-white/10 hover:bg-white/15 disabled:opacity-40 disabled:cursor-not-allowed text-[12px] font-heading font-semibold text-white transition-colors mt-4 flex items-center justify-center gap-1.5"
        onClick={submit}
      >
        <Sparkles className="w-3.5 h-3.5" />
        Generate sequence{senderMode === "multi" ? ` · ${multiCount} senders` : ""}
      </button>
      <button
        disabled={!hasSenders}
        className="text-[11px] text-white/40 hover:text-white/60 underline cursor-pointer text-center mt-2 block w-full disabled:opacity-40 disabled:cursor-not-allowed"
        onClick={handleDecideForMe}
      >
        Ultron, decide for me
      </button>
    </div>
  );
}
