"use client";

import { useState, useEffect } from "react";
import { Deal } from "@/lib/supabase";
import { supabase } from "@/lib/supabase";
import { cn, formatCurrency, stageOrder } from "@/lib/utils";
import { X, DollarSign, Mail, Calendar, FileText, AlertTriangle, ArrowRight, User, Link2, Receipt, Repeat, ExternalLink, Loader2 } from "lucide-react";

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

export default function DealPipeline({ deals, onUpdate }: DealPipelineProps) {
  const [draggedDeal, setDraggedDeal] = useState<string | null>(null);
  const [selectedDeal, setSelectedDeal] = useState<Deal | null>(null);
  const [linkedLead, setLinkedLead] = useState<Record<string, unknown> | null>(null);
  const [stripeAction, setStripeAction] = useState<string | null>(null);
  const [stripeLoading, setStripeLoading] = useState(false);
  const [stripeResult, setStripeResult] = useState<{ url?: string; message?: string; error?: string } | null>(null);

  const handleStripeAction = async (action: string, deal: Deal) => {
    if (!deal.contact_email && action !== "payment_link") {
      setStripeResult({ error: "Contact email is required for this action." });
      return;
    }
    setStripeLoading(true);
    setStripeResult(null);
    setStripeAction(action);

    try {
      const body: Record<string, unknown> = {
        action,
        deal_id: deal.id,
        company: deal.company || "Client",
        amount: Number(deal.value) || 0,
      };

      if (action === "payment_link") {
        body.description = `Payment for ${deal.company || "deal"}`;
      } else if (action === "invoice") {
        body.email = deal.contact_email;
        body.name = deal.contact_name;
        body.items = [{ description: `${deal.company || "Deal"} — ${stageLabels[deal.stage]} stage`, amount: Number(deal.value) || 0 }];
        body.days_until_due = 30;
      } else if (action === "subscribe") {
        body.email = deal.contact_email;
        body.name = deal.contact_name;
        body.interval = "month";
        body.product_name = deal.company || "Subscription";
      }

      const res = await fetch("/api/stripe/deals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });

      const data = await res.json();
      if (res.ok) {
        setStripeResult({
          url: data.url || data.invoice_url,
          message: action === "payment_link"
            ? "Payment link created"
            : action === "invoice"
            ? "Invoice created and sent"
            : "Subscription created",
        });
        onUpdate();
      } else {
        setStripeResult({ error: data.error || "Failed" });
      }
    } catch (err) {
      setStripeResult({ error: err instanceof Error ? err.message : "Network error" });
    } finally {
      setStripeLoading(false);
    }
  };

  // Fetch linked lead when deal is selected
  useEffect(() => {
    if (!selectedDeal?.lead_id) { setLinkedLead(null); return; }
    supabase.from("leads").select("name, email, company, title, score, status").eq("id", selectedDeal.lead_id).single()
      .then(({ data }) => setLinkedLead(data));
  }, [selectedDeal]);

  function getDealsForStage(stage: string): Deal[] {
    return deals.filter((d) => d.stage === stage);
  }

  function getStageValue(stage: string): number {
    return getDealsForStage(stage).reduce((sum, d) => sum + (Number(d.value) || 0), 0);
  }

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
    onUpdate();
  }

  return (
    <>
      <div className="flex gap-2 overflow-x-auto pb-2">
        {stageOrder.map((stage) => {
          const stageDeals = getDealsForStage(stage);
          const stageValue = getStageValue(stage);

          return (
            <div
              key={stage}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => handleDrop(stage)}
              className="min-w-[150px] flex-1 bg-[rgba(255,255,255,0.02)] rounded-xl border border-[rgba(255,255,255,0.06)] overflow-hidden"
            >
              <div className="px-3 py-2.5 border-b border-[rgba(255,255,255,0.06)]">
                <div className="flex items-center justify-between">
                  <h3 className="text-[11px] text-[rgba(255,255,255,0.85)] uppercase tracking-wider font-heading font-semibold">
                    {stageLabels[stage]}
                  </h3>
                  <span className="text-[10px] text-[rgba(255,255,255,0.35)] bg-[rgba(255,255,255,0.04)] px-1.5 py-0.5 rounded-full">
                    {stageDeals.length}
                  </span>
                </div>
                {stageValue > 0 && (
                  <p className="text-[10px] text-[rgba(255,255,255,0.35)] font-mono mt-0.5">
                    {formatCurrency(stageValue)}
                  </p>
                )}
              </div>

              <div className="p-1.5 space-y-1.5 min-h-[100px]">
                {stageDeals.map((deal) => (
                  <div
                    key={deal.id}
                    draggable
                    onDragStart={() => setDraggedDeal(deal.id)}
                    onClick={() => setSelectedDeal(deal)}
                    className={cn(
                      "bg-[rgba(255,255,255,0.03)] hover:bg-[rgba(255,255,255,0.06)] border border-[rgba(255,255,255,0.06)] rounded-lg p-2.5 cursor-grab active:cursor-grabbing transition-colors",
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

      {/* Deal detail modal */}
      {selectedDeal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center">
          <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={() => setSelectedDeal(null)} />
          <div className="relative w-full max-w-lg mx-4 bg-[#1a1a1a] border border-[rgba(255,255,255,0.1)] rounded-2xl shadow-[0_24px_80px_rgba(0,0,0,0.8)] max-h-[80vh] overflow-y-auto">
            <div className="p-6">
              {/* Header */}
              <div className="flex items-start justify-between mb-5">
                <div>
                  <h2 className="text-lg font-heading font-semibold text-white">
                    {selectedDeal.company || "Unknown"}
                  </h2>
                  <span className="inline-block mt-1 text-[10px] text-[rgba(255,255,255,0.6)] uppercase tracking-wider font-heading font-semibold bg-[rgba(255,255,255,0.06)] px-2 py-0.5 rounded-full capitalize">
                    {selectedDeal.stage} stage
                  </span>
                </div>
                <button onClick={() => setSelectedDeal(null)} className="p-1.5 rounded-lg text-[rgba(255,255,255,0.4)] hover:text-white hover:bg-[rgba(255,255,255,0.06)] transition-colors">
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Info rows */}
              <div className="space-y-3">
                {selectedDeal.value != null && (
                  <div className="flex items-center gap-3">
                    <DollarSign className="w-4 h-4 text-[rgba(255,255,255,0.35)] flex-shrink-0" />
                    <span className="text-sm text-white font-mono">{formatCurrency(Number(selectedDeal.value))}</span>
                    <span className="text-xs text-[rgba(255,255,255,0.4)]">{selectedDeal.probability}% probability</span>
                  </div>
                )}
                {selectedDeal.contact_name && (
                  <div className="flex items-center gap-3">
                    <Mail className="w-4 h-4 text-[rgba(255,255,255,0.35)] flex-shrink-0" />
                    <span className="text-sm text-[rgba(255,255,255,0.85)]">{selectedDeal.contact_name}</span>
                    {selectedDeal.contact_email && (
                      <span className="text-xs text-[rgba(255,255,255,0.45)]">{selectedDeal.contact_email}</span>
                    )}
                  </div>
                )}
                {selectedDeal.next_action && (
                  <div className="flex items-center gap-3">
                    <Calendar className="w-4 h-4 text-[rgba(255,255,255,0.35)] flex-shrink-0" />
                    <span className="text-sm text-[rgba(255,255,255,0.85)]">{selectedDeal.next_action}</span>
                  </div>
                )}
                {selectedDeal.last_contact_date && (
                  <div className="flex items-center gap-3">
                    <ArrowRight className="w-4 h-4 text-[rgba(255,255,255,0.35)] flex-shrink-0" />
                    <span className="text-sm text-[rgba(255,255,255,0.85)]">
                      Last contact: {new Date(selectedDeal.last_contact_date).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                    </span>
                  </div>
                )}
              </div>

              {/* Notes */}
              {selectedDeal.notes && (
                <div className="mt-5 pt-4 border-t border-[rgba(255,255,255,0.06)]">
                  <div className="flex items-center gap-2 mb-2">
                    <FileText className="w-3.5 h-3.5 text-[rgba(255,255,255,0.35)]" />
                    <h3 className="text-[11px] text-[rgba(255,255,255,0.85)] uppercase tracking-wider font-heading font-semibold">Notes</h3>
                  </div>
                  <p className="text-sm text-[rgba(255,255,255,0.7)] leading-relaxed">{selectedDeal.notes}</p>
                </div>
              )}

              {/* Loss reason */}
              {selectedDeal.loss_reason && (
                <div className="mt-4 pt-4 border-t border-[rgba(255,255,255,0.06)]">
                  <div className="flex items-center gap-2 mb-2">
                    <AlertTriangle className="w-3.5 h-3.5 text-[#EF4444]" />
                    <h3 className="text-[11px] text-[#EF4444] uppercase tracking-wider font-heading font-semibold">Loss Reason</h3>
                  </div>
                  <p className="text-sm text-[rgba(255,255,255,0.7)]">{selectedDeal.loss_reason}</p>
                </div>
              )}

              {/* Linked lead */}
              {linkedLead && (
                <div className="mt-4 pt-4 border-t border-[rgba(255,255,255,0.06)]">
                  <div className="flex items-center gap-2 mb-2">
                    <User className="w-3.5 h-3.5 text-[rgba(255,255,255,0.35)]" />
                    <h3 className="text-[11px] text-[rgba(255,255,255,0.85)] uppercase tracking-wider font-heading font-semibold">Source Lead</h3>
                  </div>
                  <div className="bg-[rgba(255,255,255,0.03)] rounded-lg p-3 border border-[rgba(255,255,255,0.06)]">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium text-white">{String(linkedLead.name || "—")}</span>
                      {Number(linkedLead.score || 0) > 0 && (
                        <span className={cn("text-xs font-medium", Number(linkedLead.score) >= 80 ? "text-emerald-400" : Number(linkedLead.score) >= 50 ? "text-amber-400" : "text-[rgba(255,255,255,0.4)]")}>
                          Score: {Number(linkedLead.score)}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 mt-1">
                      {!!linkedLead.title && <span className="text-xs text-[rgba(255,255,255,0.45)]">{String(linkedLead.title)}</span>}
                      {!!linkedLead.title && !!linkedLead.company && <span className="text-[rgba(255,255,255,0.15)]">·</span>}
                      {!!linkedLead.company && <span className="text-xs text-[rgba(255,255,255,0.45)]">{String(linkedLead.company)}</span>}
                    </div>
                    <span className="inline-block mt-1.5 text-[10px] text-[rgba(255,255,255,0.4)] uppercase tracking-wider capitalize">{String(linkedLead.status)}</span>
                  </div>
                </div>
              )}

              {/* Stripe actions */}
              <div className="mt-5 pt-4 border-t border-[rgba(255,255,255,0.06)]">
                <div className="flex items-center gap-2 mb-3">
                  <DollarSign className="w-3.5 h-3.5 text-[rgba(255,255,255,0.35)]" />
                  <h3 className="text-[11px] text-[rgba(255,255,255,0.85)] uppercase tracking-wider font-heading font-semibold">Billing</h3>
                  {selectedDeal.stage === "won" && (
                    <span className="ml-auto text-[10px] text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-full">Paid</span>
                  )}
                </div>
                {selectedDeal.stage !== "won" && selectedDeal.stage !== "lost" && (
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => handleStripeAction("payment_link", selectedDeal)}
                      disabled={stripeLoading}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-medium bg-[rgba(255,255,255,0.06)] border border-[rgba(255,255,255,0.08)] text-[rgba(255,255,255,0.85)] hover:bg-[rgba(255,255,255,0.1)] hover:border-[rgba(255,255,255,0.15)] transition-all disabled:opacity-30"
                    >
                      {stripeLoading && stripeAction === "payment_link" ? <Loader2 className="w-3 h-3 animate-spin" /> : <Link2 className="w-3 h-3" />}
                      Payment Link
                    </button>
                    <button
                      onClick={() => handleStripeAction("invoice", selectedDeal)}
                      disabled={stripeLoading}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-medium bg-[rgba(255,255,255,0.06)] border border-[rgba(255,255,255,0.08)] text-[rgba(255,255,255,0.85)] hover:bg-[rgba(255,255,255,0.1)] hover:border-[rgba(255,255,255,0.15)] transition-all disabled:opacity-30"
                    >
                      {stripeLoading && stripeAction === "invoice" ? <Loader2 className="w-3 h-3 animate-spin" /> : <Receipt className="w-3 h-3" />}
                      Invoice
                    </button>
                    <button
                      onClick={() => handleStripeAction("subscribe", selectedDeal)}
                      disabled={stripeLoading}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-medium bg-[rgba(255,255,255,0.06)] border border-[rgba(255,255,255,0.08)] text-[rgba(255,255,255,0.85)] hover:bg-[rgba(255,255,255,0.1)] hover:border-[rgba(255,255,255,0.15)] transition-all disabled:opacity-30"
                    >
                      {stripeLoading && stripeAction === "subscribe" ? <Loader2 className="w-3 h-3 animate-spin" /> : <Repeat className="w-3 h-3" />}
                      Subscribe
                    </button>
                  </div>
                )}
                {selectedDeal.stage === "lost" && (
                  <p className="text-xs text-[rgba(255,255,255,0.4)]">Deal closed — no billing actions available.</p>
                )}

                {/* Result */}
                {stripeResult && (
                  <div className={cn("mt-3 rounded-lg p-3 text-xs", stripeResult.error ? "bg-red-500/10 border border-red-500/20" : "bg-emerald-500/10 border border-emerald-500/20")}>
                    {stripeResult.error ? (
                      <p className="text-red-400">{stripeResult.error}</p>
                    ) : (
                      <div>
                        <p className="text-emerald-400 font-medium">{stripeResult.message}</p>
                        {stripeResult.url && (
                          <a
                            href={stripeResult.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex items-center gap-1 mt-1.5 text-[#DA4E24] hover:underline"
                          >
                            <ExternalLink className="w-3 h-3" />
                            Open link
                          </a>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Stripe metadata (if deal has Stripe data) */}
              {!!(selectedDeal.metadata && (selectedDeal.metadata as Record<string, unknown>).stripe_payment_link) && (
                <div className="mt-3 pt-3 border-t border-[rgba(255,255,255,0.04)]">
                  <a
                    href={(selectedDeal.metadata as Record<string, string>).stripe_payment_link}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-1.5 text-[11px] text-[#DA4E24] hover:underline"
                  >
                    <Link2 className="w-3 h-3" />
                    Payment link
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
