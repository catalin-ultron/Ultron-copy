"use client";

import { useState, useEffect, useCallback } from "react";
import { supabase, Deal } from "@/lib/supabase";
import { cn, formatCurrency, stageOrder } from "@/lib/utils";
import { X, DollarSign, Mail, Calendar, FileText, TrendingUp, Target, Loader2 } from "lucide-react";

const stageLabels: Record<string, string> = {
  discovery: "Discovery",
  proposal: "Proposal",
  negotiation: "Negotiation",
  verbal: "Verbal",
  contract: "Contract",
  won: "Won",
  lost: "Lost",
};

const stageColors: Record<string, string> = {
  discovery: "border-t-[rgba(255,255,255,0.3)]",
  proposal: "border-t-[#DA4E24]",
  negotiation: "border-t-[#E8A838]",
  verbal: "border-t-[#6366F1]",
  contract: "border-t-[#F97316]",
  won: "border-t-[#22C55E]",
  lost: "border-t-[#EF4444]",
};

const stageDotColors: Record<string, string> = {
  discovery: "bg-[rgba(255,255,255,0.3)]",
  proposal: "bg-[#DA4E24]",
  negotiation: "bg-[#E8A838]",
  verbal: "bg-[#6366F1]",
  contract: "bg-[#F97316]",
  won: "bg-[#22C55E]",
  lost: "bg-[#EF4444]",
};

export default function DealsModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [deals, setDeals] = useState<Deal[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedDeal, setSelectedDeal] = useState<Deal | null>(null);
  const [draggedDeal, setDraggedDeal] = useState<string | null>(null);

  const fetchDeals = useCallback(async () => {
    setLoading(true);
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { setLoading(false); return; }
    const { data } = await supabase
      .from("deals")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false });
    setDeals(data || []);
    setLoading(false);
  }, []);

  useEffect(() => {
    if (open) fetchDeals();
  }, [open, fetchDeals]);

  // Escape to close
  useEffect(() => {
    if (!open) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (selectedDeal) setSelectedDeal(null);
        else onClose();
      }
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [open, onClose, selectedDeal]);

  if (!open) return null;

  function getDealsForStage(stage: string): Deal[] {
    return deals.filter((d) => d.stage === stage);
  }

  function getStageValue(stage: string): number {
    return getDealsForStage(stage).reduce((sum, d) => sum + (Number(d.value) || 0), 0);
  }

  const totalPipeline = deals.reduce((sum, d) => sum + (Number(d.value) || 0), 0);
  const weightedPipeline = deals.reduce((sum, d) => sum + (Number(d.value) || 0) * ((d.probability || 0) / 100), 0);
  const wonDeals = deals.filter(d => d.stage === "won");
  const wonValue = wonDeals.reduce((sum, d) => sum + (Number(d.value) || 0), 0);

  async function handleDrop(stage: string) {
    if (!draggedDeal) return;
    const probability: Record<string, number> = {
      discovery: 10, proposal: 25, negotiation: 50, verbal: 75, contract: 90, won: 100, lost: 0,
    };
    await supabase
      .from("deals")
      .update({ stage, probability: probability[stage] || 0 })
      .eq("id", draggedDeal);
    setDraggedDeal(null);
    fetchDeals();
  }

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center">
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full max-w-[95vw] xl:max-w-[1400px] mx-4 bg-[#1a1a1a] border border-[rgba(255,255,255,0.1)] rounded-2xl shadow-[0_24px_80px_rgba(0,0,0,0.8)] max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-6 pt-5 pb-4 border-b border-[rgba(255,255,255,0.06)]">
          <div>
            <h2 className="text-lg font-heading font-semibold text-white">Deal Pipeline</h2>
            <p className="text-xs text-[rgba(255,255,255,0.45)] mt-0.5">Track and manage your sales pipeline</p>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg text-[rgba(255,255,255,0.4)] hover:text-white hover:bg-[rgba(255,255,255,0.06)] transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Metrics bar */}
        {deals.length > 0 && (
          <div className="flex items-center gap-6 px-6 py-3 border-b border-[rgba(255,255,255,0.06)]">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-[rgba(218,78,36,0.15)] flex items-center justify-center">
                <DollarSign className="w-3.5 h-3.5 text-[#DA4E24]" />
              </div>
              <div>
                <p className="text-[10px] text-[rgba(255,255,255,0.45)] uppercase tracking-wider font-heading font-semibold">Pipeline</p>
                <p className="text-sm font-mono font-bold text-white">{formatCurrency(totalPipeline)}</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-[rgba(99,102,241,0.15)] flex items-center justify-center">
                <TrendingUp className="w-3.5 h-3.5 text-[#6366F1]" />
              </div>
              <div>
                <p className="text-[10px] text-[rgba(255,255,255,0.45)] uppercase tracking-wider font-heading font-semibold">Weighted</p>
                <p className="text-sm font-mono font-bold text-white">{formatCurrency(weightedPipeline)}</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-[rgba(34,197,94,0.15)] flex items-center justify-center">
                <Target className="w-3.5 h-3.5 text-[#22C55E]" />
              </div>
              <div>
                <p className="text-[10px] text-[rgba(255,255,255,0.45)] uppercase tracking-wider font-heading font-semibold">Won</p>
                <p className="text-sm font-mono font-bold text-white">{formatCurrency(wonValue)} ({wonDeals.length})</p>
              </div>
            </div>
          </div>
        )}

        {/* Pipeline content */}
        <div className="flex-1 overflow-auto p-6">
          {loading ? (
            <div className="flex items-center justify-center py-20">
              <Loader2 className="w-5 h-5 text-[rgba(255,255,255,0.3)] animate-spin" />
            </div>
          ) : deals.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-20 text-center">
              <div className="w-12 h-12 rounded-xl bg-[rgba(255,255,255,0.04)] flex items-center justify-center mb-4">
                <DollarSign className="w-6 h-6 text-[rgba(255,255,255,0.2)]" />
              </div>
              <h3 className="text-sm font-heading font-semibold text-white mb-1">No deals yet</h3>
              <p className="text-xs text-[rgba(255,255,255,0.45)] max-w-xs">
                Ask Ultron to research companies and create deals, or they&apos;ll appear here as your sales pipeline grows.
              </p>
            </div>
          ) : (
            <div className="flex gap-3 overflow-x-auto pb-2">
              {stageOrder.map((stage) => {
                const stageDeals = getDealsForStage(stage);
                const stageValue = getStageValue(stage);

                return (
                  <div
                    key={stage}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => handleDrop(stage)}
                    className={cn(
                      "flex-shrink-0 w-56 bg-[rgba(255,255,255,0.02)] rounded-xl border border-[rgba(255,255,255,0.06)] overflow-hidden border-t-2",
                      stageColors[stage]
                    )}
                  >
                    <div className="px-3 py-2.5">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-1.5">
                          <div className={cn("w-1.5 h-1.5 rounded-full", stageDotColors[stage])} />
                          <h3 className="text-xs font-heading font-semibold text-[rgba(255,255,255,0.85)]">
                            {stageLabels[stage]}
                          </h3>
                        </div>
                        <span className="text-[10px] text-[rgba(255,255,255,0.35)] bg-[rgba(255,255,255,0.04)] px-1.5 py-0.5 rounded-full">
                          {stageDeals.length}
                        </span>
                      </div>
                      {stageValue > 0 && (
                        <p className="text-[10px] text-[rgba(255,255,255,0.35)] mt-0.5 font-mono">
                          {formatCurrency(stageValue)}
                        </p>
                      )}
                    </div>

                    <div className="px-2 pb-2 space-y-1.5 min-h-[120px]">
                      {stageDeals.map((deal) => (
                        <div
                          key={deal.id}
                          draggable
                          onDragStart={() => setDraggedDeal(deal.id)}
                          onClick={() => setSelectedDeal(deal)}
                          className={cn(
                            "bg-[rgba(255,255,255,0.04)] hover:bg-[rgba(255,255,255,0.06)] border border-[rgba(255,255,255,0.06)] rounded-lg p-2.5 cursor-grab active:cursor-grabbing transition-colors",
                            draggedDeal === deal.id && "opacity-40"
                          )}
                        >
                          <h4 className="text-xs font-medium text-white truncate">
                            {deal.company || "Unknown"}
                          </h4>
                          {deal.contact_name && (
                            <p className="text-[10px] text-[rgba(255,255,255,0.45)] truncate mt-0.5">
                              {deal.contact_name}
                            </p>
                          )}
                          <div className="flex items-center justify-between mt-1.5">
                            {deal.value != null && (
                              <span className="text-[11px] font-mono font-bold text-white">
                                {formatCurrency(Number(deal.value))}
                              </span>
                            )}
                            <span className="text-[10px] text-[rgba(255,255,255,0.3)]">
                              {deal.probability}%
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Deal detail slide-over */}
      {selectedDeal && (
        <>
          <div className="fixed inset-0 z-[101]" onClick={() => setSelectedDeal(null)} />
          <div className="fixed right-0 top-0 bottom-0 w-full max-w-md bg-[#1a1a1a] border-l border-[rgba(255,255,255,0.1)] z-[102] overflow-y-auto shadow-[0_0_60px_rgba(0,0,0,0.6)]">
            <div className="p-6">
              <div className="flex items-start justify-between mb-6">
                <div>
                  <h2 className="text-lg font-heading font-semibold text-white">
                    {selectedDeal.company || "Unknown"}
                  </h2>
                  <div className="flex items-center gap-2 mt-1">
                    <div className={cn("w-2 h-2 rounded-full", stageDotColors[selectedDeal.stage] || "bg-[rgba(255,255,255,0.3)]")} />
                    <p className="text-xs text-[rgba(255,255,255,0.6)] capitalize">
                      {selectedDeal.stage} stage
                    </p>
                  </div>
                </div>
                <button onClick={() => setSelectedDeal(null)} className="p-1.5 rounded-lg text-[rgba(255,255,255,0.4)] hover:text-white hover:bg-[rgba(255,255,255,0.06)] transition-colors">
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-4">
                {selectedDeal.value != null && (
                  <div className="flex items-center gap-3 text-sm">
                    <DollarSign className="w-4 h-4 text-[rgba(255,255,255,0.35)]" />
                    <span className="text-[rgba(255,255,255,0.85)] font-mono">
                      {formatCurrency(Number(selectedDeal.value))}
                    </span>
                    <span className="text-[rgba(255,255,255,0.4)] text-xs">({selectedDeal.probability}%)</span>
                  </div>
                )}
                {selectedDeal.contact_name && (
                  <div className="flex items-center gap-3 text-sm">
                    <Mail className="w-4 h-4 text-[rgba(255,255,255,0.35)]" />
                    <div>
                      <span className="text-[rgba(255,255,255,0.85)]">{selectedDeal.contact_name}</span>
                      {selectedDeal.contact_email && (
                        <span className="text-[rgba(255,255,255,0.45)] ml-2 text-xs">({selectedDeal.contact_email})</span>
                      )}
                    </div>
                  </div>
                )}
                {selectedDeal.next_action && (
                  <div className="flex items-center gap-3 text-sm">
                    <Calendar className="w-4 h-4 text-[rgba(255,255,255,0.35)]" />
                    <span className="text-[rgba(255,255,255,0.85)]">{selectedDeal.next_action}</span>
                  </div>
                )}
                {selectedDeal.notes && (
                  <div className="pt-4 border-t border-[rgba(255,255,255,0.06)]">
                    <div className="flex items-center gap-2 mb-2">
                      <FileText className="w-4 h-4 text-[rgba(255,255,255,0.35)]" />
                      <h3 className="text-xs font-heading font-semibold text-[rgba(255,255,255,0.85)]">Notes</h3>
                    </div>
                    <p className="text-sm text-[rgba(255,255,255,0.7)] leading-relaxed">
                      {selectedDeal.notes}
                    </p>
                  </div>
                )}
                {selectedDeal.loss_reason && (
                  <div className="pt-4 border-t border-[rgba(255,255,255,0.06)]">
                    <h3 className="text-xs font-heading font-semibold text-[#EF4444] mb-1">Loss Reason</h3>
                    <p className="text-sm text-[rgba(255,255,255,0.7)]">{selectedDeal.loss_reason}</p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
