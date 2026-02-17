"use client";

import { useState } from "react";
import { Deal } from "@/lib/supabase";
import { supabase } from "@/lib/supabase";
import { cn, formatCurrency, stageOrder } from "@/lib/utils";
import { X, DollarSign, Mail, Calendar, FileText } from "lucide-react";

type DealPipelineProps = {
  deals: Deal[];
  onUpdate: () => void;
};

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
  discovery: "border-t-text-tertiary",
  proposal: "border-t-primary",
  negotiation: "border-t-warning",
  verbal: "border-t-secondary",
  contract: "border-t-primary-hover",
  won: "border-t-success",
  lost: "border-t-danger",
};

export default function DealPipeline({ deals, onUpdate }: DealPipelineProps) {
  const [draggedDeal, setDraggedDeal] = useState<string | null>(null);
  const [selectedDeal, setSelectedDeal] = useState<Deal | null>(null);

  function getDealsForStage(stage: string): Deal[] {
    return deals.filter((d) => d.stage === stage);
  }

  function getStageValue(stage: string): number {
    return getDealsForStage(stage).reduce((sum, d) => sum + (Number(d.value) || 0), 0);
  }

  function handleDragStart(dealId: string) {
    setDraggedDeal(dealId);
  }

  function handleDragOver(e: React.DragEvent) {
    e.preventDefault();
  }

  async function handleDrop(stage: string) {
    if (!draggedDeal) return;

    const probability: Record<string, number> = {
      discovery: 10,
      proposal: 25,
      negotiation: 50,
      verbal: 75,
      contract: 90,
      won: 100,
      lost: 0,
    };

    await supabase
      .from("deals")
      .update({ stage, probability: probability[stage] || 0 })
      .eq("id", draggedDeal);

    setDraggedDeal(null);
    onUpdate();
  }

  return (
    <>
      <div className="flex gap-3 overflow-x-auto pb-4">
        {stageOrder.map((stage) => {
          const stageDeals = getDealsForStage(stage);
          const stageValue = getStageValue(stage);

          return (
            <div
              key={stage}
              onDragOver={handleDragOver}
              onDrop={() => handleDrop(stage)}
              className={cn(
                "flex-shrink-0 w-64 bg-surface rounded-xl border border-border overflow-hidden border-t-2",
                stageColors[stage]
              )}
            >
              <div className="px-3 py-3 border-b border-border">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-heading font-semibold text-text-primary">
                    {stageLabels[stage]}
                  </h3>
                  <span className="text-xs text-text-tertiary bg-background px-2 py-0.5 rounded-full">
                    {stageDeals.length}
                  </span>
                </div>
                {stageValue > 0 && (
                  <p className="text-xs text-text-tertiary mt-1">
                    {formatCurrency(stageValue)}
                  </p>
                )}
              </div>

              <div className="p-2 space-y-2 min-h-[200px]">
                {stageDeals.map((deal) => (
                  <div
                    key={deal.id}
                    draggable
                    onDragStart={() => handleDragStart(deal.id)}
                    onClick={() => setSelectedDeal(deal)}
                    className={cn(
                      "glass-card rounded-lg p-3 cursor-grab active:cursor-grabbing transition-all",
                      draggedDeal === deal.id && "opacity-50"
                    )}
                  >
                    <h4 className="text-sm font-medium text-text-primary truncate">
                      {deal.company || "Unknown"}
                    </h4>
                    {deal.contact_name && (
                      <p className="text-xs text-text-tertiary truncate mt-0.5">
                        {deal.contact_name}
                      </p>
                    )}
                    <div className="flex items-center justify-between mt-2">
                      {deal.value != null && (
                        <span className="text-xs font-mono font-bold text-text-primary">
                          {formatCurrency(Number(deal.value))}
                        </span>
                      )}
                      <span className="text-[10px] text-text-tertiary">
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

      {/* Deal detail panel */}
      {selectedDeal && (
        <>
          <div className="fixed inset-0 bg-black/40 z-40" onClick={() => setSelectedDeal(null)} />
          <div className="fixed right-0 top-0 bottom-0 w-full max-w-md bg-surface border-l border-border z-50 overflow-y-auto">
            <div className="p-6">
              <div className="flex items-start justify-between mb-6">
                <div>
                  <h2 className="text-lg font-heading font-semibold text-text-primary">
                    {selectedDeal.company || "Unknown"}
                  </h2>
                  <p className="text-sm text-text-secondary capitalize">
                    {selectedDeal.stage} stage
                  </p>
                </div>
                <button onClick={() => setSelectedDeal(null)} className="p-1 text-text-tertiary hover:text-text-primary">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-4">
                {selectedDeal.value != null && (
                  <div className="flex items-center gap-3 text-sm">
                    <DollarSign className="w-4 h-4 text-text-tertiary" />
                    <span className="text-text-secondary font-mono">
                      {formatCurrency(Number(selectedDeal.value))}
                    </span>
                    <span className="text-text-tertiary">({selectedDeal.probability}% probability)</span>
                  </div>
                )}
                {selectedDeal.contact_name && (
                  <div className="flex items-center gap-3 text-sm">
                    <Mail className="w-4 h-4 text-text-tertiary" />
                    <div>
                      <span className="text-text-secondary">{selectedDeal.contact_name}</span>
                      {selectedDeal.contact_email && (
                        <span className="text-text-tertiary ml-2">({selectedDeal.contact_email})</span>
                      )}
                    </div>
                  </div>
                )}
                {selectedDeal.next_action && (
                  <div className="flex items-center gap-3 text-sm">
                    <Calendar className="w-4 h-4 text-text-tertiary" />
                    <span className="text-text-secondary">{selectedDeal.next_action}</span>
                  </div>
                )}
                {selectedDeal.notes && (
                  <div className="pt-4 border-t border-border">
                    <div className="flex items-center gap-2 mb-2">
                      <FileText className="w-4 h-4 text-text-tertiary" />
                      <h3 className="text-sm font-medium text-text-primary">Notes</h3>
                    </div>
                    <p className="text-sm text-text-secondary leading-relaxed">
                      {selectedDeal.notes}
                    </p>
                  </div>
                )}
                {selectedDeal.loss_reason && (
                  <div className="pt-4 border-t border-border">
                    <h3 className="text-sm font-medium text-danger mb-1">Loss Reason</h3>
                    <p className="text-sm text-text-secondary">{selectedDeal.loss_reason}</p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </>
      )}
    </>
  );
}
