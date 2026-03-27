"use client";

import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/lib/supabase";
import type { LeadActivity } from "@/lib/supabase";
import { formatRelativeTime, truncate } from "@/lib/utils";
import {
  StickyNote,
  Mail,
  Phone,
  Users,
  CheckSquare,
  ArrowRightLeft,
  TrendingUp,
  Sparkles,
  Cog,
  Plus,
  Send,
  Loader2,
} from "lucide-react";

type ActivityTimelineProps = {
  leadId: string;
};

const activityConfig: Record<
  LeadActivity["type"],
  { color: string; icon: typeof StickyNote }
> = {
  note: { color: "#3B82F6", icon: StickyNote },
  email: { color: "#22C55E", icon: Mail },
  call: { color: "#F97316", icon: Phone },
  meeting: { color: "#A855F7", icon: Users },
  task: { color: "#EAB308", icon: CheckSquare },
  status_change: { color: "#9CA3AF", icon: ArrowRightLeft },
  score_change: { color: "#DA4E24", icon: TrendingUp },
  enrichment: { color: "#06B6D4", icon: Sparkles },
  system: { color: "#9CA3AF", icon: Cog },
};

export default function ActivityTimeline({ leadId }: ActivityTimelineProps) {
  const [activities, setActivities] = useState<LeadActivity[]>([]);
  const [loading, setLoading] = useState(true);
  const [showNoteInput, setShowNoteInput] = useState(false);
  const [noteText, setNoteText] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const fetchActivities = useCallback(async () => {
    setLoading(true);
    const { data } = await supabase
      .from("crm_activities")
      .select("*")
      .eq("lead_id", leadId)
      .order("created_at", { ascending: false });

    if (data) setActivities(data as LeadActivity[]);
    setLoading(false);
  }, [leadId]);

  useEffect(() => {
    fetchActivities();
  }, [fetchActivities]);

  async function handleAddNote() {
    if (!noteText.trim()) return;
    setSubmitting(true);

    try {
      await fetch("/api/crm/activities", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          lead_id: leadId,
          type: "note",
          title: "Note added",
          description: noteText.trim(),
        }),
      });

      setNoteText("");
      setShowNoteInput(false);
      await fetchActivities();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="rounded-lg border border-[rgba(255,255,255,0.08)] bg-[#0A0A0A] p-5">
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-[11px] text-[rgba(255,255,255,0.85)] uppercase tracking-wider font-heading font-semibold">
          Activity Timeline
        </h3>
        <button
          onClick={() => setShowNoteInput(!showNoteInput)}
          className="flex items-center gap-1.5 rounded-md bg-[#DA4E24] px-3 py-1.5 text-xs font-heading font-semibold text-white hover:bg-[#c4441f] transition-colors"
        >
          <Plus size={14} />
          Add note
        </button>
      </div>

      {/* Inline note input */}
      {showNoteInput && (
        <div className="mb-4 flex gap-2">
          <input
            type="text"
            value={noteText}
            onChange={(e) => setNoteText(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleAddNote()}
            placeholder="Write a note..."
            className="flex-1 rounded-md border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.04)] px-3 py-2 text-sm font-body text-[rgba(255,255,255,0.85)] placeholder:text-[rgba(255,255,255,0.40)] focus:outline-none focus:border-[#DA4E24]"
            autoFocus
          />
          <button
            onClick={handleAddNote}
            disabled={submitting || !noteText.trim()}
            className="flex items-center gap-1.5 rounded-md bg-[#DA4E24] px-3 py-2 text-xs font-heading font-semibold text-white hover:bg-[#c4441f] transition-colors disabled:opacity-50"
          >
            {submitting ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
          </button>
        </div>
      )}

      {/* Timeline */}
      {loading ? (
        <div className="flex items-center justify-center py-10">
          <Loader2 size={20} className="animate-spin text-[rgba(255,255,255,0.60)]" />
        </div>
      ) : activities.length === 0 ? (
        <p className="text-center text-sm font-body text-[rgba(255,255,255,0.60)] py-10">
          No activities yet
        </p>
      ) : (
        <div className="relative">
          {/* Vertical line */}
          <div className="absolute left-[15px] top-2 bottom-2 w-px bg-[rgba(255,255,255,0.08)]" />

          <div className="space-y-4">
            {activities.map((activity) => {
              const config = activityConfig[activity.type] || activityConfig.system;
              const Icon = config.icon;

              return (
                <div key={activity.id} className="relative flex gap-3 pl-0">
                  {/* Icon circle */}
                  <div
                    className="relative z-10 flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-full"
                    style={{ backgroundColor: `${config.color}20` }}
                  >
                    <Icon size={14} style={{ color: config.color }} />
                  </div>

                  {/* Content */}
                  <div className="flex-1 min-w-0 pt-0.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-heading font-semibold text-[rgba(255,255,255,0.85)]">
                        {activity.title}
                      </span>
                      <span className="shrink-0 text-xs font-body text-[rgba(255,255,255,0.60)]">
                        {formatRelativeTime(activity.created_at)}
                      </span>
                    </div>
                    {activity.description && (
                      <p className="mt-0.5 text-sm font-body text-[rgba(255,255,255,0.80)]">
                        {truncate(activity.description, 140)}
                      </p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
