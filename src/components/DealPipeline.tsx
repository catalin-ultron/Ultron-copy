"use client";

import { useState, useEffect, useRef } from "react";
import { Deal } from "@/lib/supabase";
import { supabase } from "@/lib/supabase";
import { cn, formatCurrency, stageOrder } from "@/lib/utils";
import { X, DollarSign, Mail, Calendar, FileText, AlertTriangle, ArrowRight, User, Link2, Receipt, Repeat, ExternalLink, Loader2, PenTool, CheckCircle2, Upload, Send, Copy, MoreVertical, Trash2, ChevronDown, ChevronRight, ArrowRightLeft } from "lucide-react";

type DealPipelineProps = {
  deals: Deal[];
  onUpdate: () => void;
};

type AgreementRecipient = {
  id: string;
  name?: string | null;
  email: string;
  role: string;
  signing_status?: string;
  token?: string | null;
};

type AgreementWithRecipients = {
  id: string;
  title?: string;
  status: string;
  file_name: string;
  agreement_recipients?: AgreementRecipient[];
  [key: string]: unknown;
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

const STAGE_COLLAPSE_THRESHOLD = 5;

export default function DealPipeline({ deals, onUpdate }: DealPipelineProps) {
  const [draggedDeal, setDraggedDeal] = useState<string | null>(null);
  const [selectedDeal, setSelectedDeal] = useState<Deal | null>(null);
  const [contextMenu, setContextMenu] = useState<{ dealId: string; x: number; y: number } | null>(null);
  const [expandedStages, setExpandedStages] = useState<Set<string>>(new Set());
  const [deletingDeal, setDeletingDeal] = useState<string | null>(null);
  const [linkedLead, setLinkedLead] = useState<Record<string, unknown> | null>(null);
  const [stripeAction, setStripeAction] = useState<string | null>(null);
  const [stripeLoading, setStripeLoading] = useState(false);
  const [stripeResult, setStripeResult] = useState<{ url?: string; message?: string; error?: string } | null>(null);

  // Agreement integration
  const [linkedAgreement, setLinkedAgreement] = useState<AgreementWithRecipients | null>(null);
  const [agreementLoading, setAgreementLoading] = useState(false);
  const [creatingAgreement, setCreatingAgreement] = useState(false);
  const [sendingAgreement, setSendingAgreement] = useState(false);
  const [agreementResult, setAgreementResult] = useState<string | null>(null);
  const [linkCopied, setLinkCopied] = useState(false);
  const agreementFileRef = useRef<HTMLInputElement>(null);
  const STORAGE_BUCKET = "canvas-exports";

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

  // Fetch linked agreement when deal is selected
  useEffect(() => {
    if (!selectedDeal) { setLinkedAgreement(null); setAgreementResult(null); return; }
    setAgreementLoading(true);
    setAgreementResult(null);
    fetch(`/api/agreements?deal_id=${selectedDeal.id}`)
      .then(r => r.ok ? r.json() : { agreements: [] })
      .then(data => setLinkedAgreement(data.agreements?.[0] || null))
      .catch(() => {})
      .finally(() => setAgreementLoading(false));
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

  async function handleDeleteDeal(dealId: string) {
    setDeletingDeal(dealId);
    await supabase.from("deals").delete().eq("id", dealId);
    setContextMenu(null);
    setDeletingDeal(null);
    if (selectedDeal?.id === dealId) setSelectedDeal(null);
    onUpdate();
  }

  async function handleMoveDeal(dealId: string, newStage: string) {
    const probability: Record<string, number> = {
      discovery: 10, proposal: 25, negotiation: 50, verbal: 75, contract: 90, won: 100, lost: 0,
    };
    await supabase.from("deals").update({ stage: newStage, probability: probability[newStage] || 0 }).eq("id", dealId);
    setContextMenu(null);
    onUpdate();
  }

  function toggleStageExpand(stage: string) {
    setExpandedStages((prev) => {
      const next = new Set(prev);
      if (next.has(stage)) next.delete(stage);
      else next.add(stage);
      return next;
    });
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

              <div className="p-1.5 space-y-1.5 min-h-[60px]">
                {(() => {
                  const isExpanded = expandedStages.has(stage);
                  const visible = stageDeals.length > STAGE_COLLAPSE_THRESHOLD && !isExpanded
                    ? stageDeals.slice(0, STAGE_COLLAPSE_THRESHOLD)
                    : stageDeals;
                  const hidden = stageDeals.length - visible.length;
                  return (
                    <>
                      {visible.map((deal) => (
                        <div
                          key={deal.id}
                          draggable
                          onDragStart={() => setDraggedDeal(deal.id)}
                          onClick={() => setSelectedDeal(deal)}
                          className={cn(
                            "group relative bg-[rgba(255,255,255,0.03)] hover:bg-[rgba(255,255,255,0.06)] border border-[rgba(255,255,255,0.06)] rounded-lg p-2.5 cursor-grab active:cursor-grabbing transition-colors",
                            draggedDeal === deal.id && "opacity-40"
                          )}
                        >
                          {/* 3-dot context menu trigger */}
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              const rect = e.currentTarget.getBoundingClientRect();
                              setContextMenu({ dealId: deal.id, x: rect.right - 8, y: rect.bottom + 4 });
                            }}
                            className="absolute top-2 right-1.5 p-0.5 rounded opacity-0 group-hover:opacity-100 text-[rgba(255,255,255,0.3)] hover:text-white hover:bg-[rgba(255,255,255,0.08)] transition-all"
                          >
                            <MoreVertical className="w-3 h-3" />
                          </button>

                          <h4 className="text-xs font-medium text-white truncate pr-4">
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
                      {hidden > 0 && (
                        <button
                          onClick={() => toggleStageExpand(stage)}
                          className="w-full flex items-center justify-center gap-1 py-1.5 text-[10px] text-[rgba(255,255,255,0.4)] hover:text-[rgba(255,255,255,0.7)] transition-colors"
                        >
                          <ChevronDown className="w-3 h-3" />
                          Show {hidden} more
                        </button>
                      )}
                      {stageDeals.length > STAGE_COLLAPSE_THRESHOLD && isExpanded && (
                        <button
                          onClick={() => toggleStageExpand(stage)}
                          className="w-full flex items-center justify-center gap-1 py-1.5 text-[10px] text-[rgba(255,255,255,0.4)] hover:text-[rgba(255,255,255,0.7)] transition-colors"
                        >
                          <ChevronRight className="w-3 h-3" />
                          Show less
                        </button>
                      )}
                    </>
                  );
                })()}
              </div>
            </div>
          );
        })}
      </div>

      {/* Context menu dropdown */}
      {contextMenu && (
        <>
          <div className="fixed inset-0 z-[90]" onClick={() => setContextMenu(null)} />
          <div
            className="fixed z-[95] w-40 bg-[#1a1a1a] border border-[rgba(255,255,255,0.1)] rounded-lg shadow-xl py-1"
            style={{ left: contextMenu.x - 160, top: contextMenu.y }}
          >
            {Object.entries(stageLabels)
              .filter(([s]) => {
                const deal = deals.find((d) => d.id === contextMenu.dealId);
                return deal && s !== deal.stage;
              })
              .map(([s, label]) => (
                <button
                  key={s}
                  onClick={() => handleMoveDeal(contextMenu.dealId, s)}
                  className="w-full flex items-center gap-2 px-3 py-1.5 text-xs text-[rgba(255,255,255,0.7)] hover:bg-[rgba(255,255,255,0.06)] hover:text-white transition-colors text-left"
                >
                  <ArrowRightLeft className="w-3 h-3 text-[rgba(255,255,255,0.3)]" />
                  {label}
                </button>
              ))}
            <div className="border-t border-[rgba(255,255,255,0.06)] my-1" />
            <button
              onClick={() => handleDeleteDeal(contextMenu.dealId)}
              disabled={deletingDeal === contextMenu.dealId}
              className="w-full flex items-center gap-2 px-3 py-1.5 text-xs text-red-400 hover:bg-red-500/10 transition-colors text-left disabled:opacity-40"
            >
              <Trash2 className="w-3 h-3" />
              {deletingDeal === contextMenu.dealId ? "Deleting..." : "Delete deal"}
            </button>
          </div>
        </>
      )}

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

              {/* Agreement section */}
              <div className="mt-5 pt-4 border-t border-[rgba(255,255,255,0.06)]">
                <div className="flex items-center gap-2 mb-3">
                  <PenTool className="w-3.5 h-3.5 text-[rgba(255,255,255,0.35)]" />
                  <h3 className="text-[11px] text-[rgba(255,255,255,0.85)] uppercase tracking-wider font-heading font-semibold">Agreement</h3>
                  {linkedAgreement?.status === "completed" && (
                    <span className="ml-auto text-[10px] text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-full flex items-center gap-1">
                      <CheckCircle2 className="w-3 h-3" /> Signed
                    </span>
                  )}
                </div>

                {agreementLoading ? (
                  <div className="flex items-center gap-2 text-xs text-[rgba(255,255,255,0.4)]">
                    <Loader2 className="w-3 h-3 animate-spin" /> Loading...
                  </div>
                ) : linkedAgreement ? (
                  <div className="bg-[rgba(255,255,255,0.03)] rounded-lg p-3 border border-[rgba(255,255,255,0.06)]">
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-sm font-medium text-white truncate">{linkedAgreement.title}</span>
                      <span className={cn("text-[10px] px-2 py-0.5 rounded-full capitalize",
                        linkedAgreement.status === "completed" ? "text-emerald-400 bg-emerald-500/10" :
                        linkedAgreement.status === "pending" ? "text-amber-400 bg-amber-500/10" :
                        "text-[rgba(255,255,255,0.5)] bg-[rgba(255,255,255,0.05)]"
                      )}>{linkedAgreement.status}</span>
                    </div>
                    <p className="text-[10px] text-[rgba(255,255,255,0.4)] mb-2">{linkedAgreement.file_name}</p>

                    {/* Signing progress */}
                    {(() => {
                      const recipients = linkedAgreement.agreement_recipients || [];
                      const signers = recipients.filter((r: AgreementRecipient) => r.role === "signer");
                      const signed = signers.filter((r: AgreementRecipient) => r.signing_status === "signed").length;
                      if (signers.length === 0) return null;
                      const pct = (signed / signers.length) * 100;
                      return (
                        <div className="mb-2">
                          <div className="w-full h-[3px] rounded-full bg-[rgba(255,255,255,0.08)] mb-1">
                            <div className="h-full rounded-full bg-emerald-500/60 transition-all" style={{ width: `${pct}%` }} />
                          </div>
                          <p className="text-[10px] text-[rgba(255,255,255,0.4)]">{signed}/{signers.length} signed</p>
                        </div>
                      );
                    })()}

                    {/* Signer list with copy link */}
                    {(linkedAgreement.agreement_recipients || []).filter((r: AgreementRecipient) => r.role === "signer").map((r: AgreementRecipient) => (
                      <div key={r.id} className="flex items-center justify-between py-1">
                        <div className="flex items-center gap-2">
                          <div className="w-5 h-5 rounded-full bg-[rgba(255,255,255,0.08)] flex items-center justify-center text-[8px] text-[rgba(255,255,255,0.5)]">
                            {(r.name || r.email).charAt(0).toUpperCase()}
                          </div>
                          <span className="text-[11px] text-[rgba(255,255,255,0.7)]">{r.name || r.email}</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <span className={cn("text-[9px] px-1.5 py-0.5 rounded-full",
                            r.signing_status === "signed" ? "text-emerald-400 bg-emerald-500/10" : "text-[rgba(255,255,255,0.35)] bg-[rgba(255,255,255,0.05)]"
                          )}>{r.signing_status === "signed" ? "Signed" : "Pending"}</span>
                          {r.token && (
                            <button onClick={() => {
                              navigator.clipboard.writeText(`${window.location.origin}/sign/${r.token}`);
                              setLinkCopied(true);
                              setTimeout(() => setLinkCopied(false), 2000);
                            }} className="p-0.5 text-[rgba(255,255,255,0.2)] hover:text-white transition-colors" title="Copy signing link">
                              {linkCopied ? <CheckCircle2 className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                            </button>
                          )}
                        </div>
                      </div>
                    ))}

                    {/* Actions */}
                    <div className="flex gap-2 mt-2">
                      {linkedAgreement.status === "draft" && (
                        <button
                          disabled={sendingAgreement}
                          onClick={async () => {
                            setSendingAgreement(true);
                            setAgreementResult(null);
                            try {
                              const res = await fetch("/api/agreements/send", {
                                method: "POST",
                                headers: { "Content-Type": "application/json" },
                                body: JSON.stringify({ agreement_id: linkedAgreement.id }),
                              });
                              if (res.ok) {
                                const data = await res.json();
                                setAgreementResult(`Sent to ${data.sent}/${data.total} signers`);
                                setLinkedAgreement({ ...linkedAgreement, status: "pending" });
                              } else {
                                const err = await res.json().catch(() => ({}));
                                setAgreementResult(`Error: ${err.error || "Failed"}`);
                              }
                            } catch { setAgreementResult("Error: Network failure"); }
                            finally { setSendingAgreement(false); }
                          }}
                          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-medium bg-white text-[#0a0a0a] hover:bg-[rgba(255,255,255,0.9)] transition-all disabled:opacity-30"
                        >
                          {sendingAgreement ? <Loader2 className="w-3 h-3 animate-spin" /> : <Send className="w-3 h-3" />}
                          Send for Signing
                        </button>
                      )}
                      {linkedAgreement.status === "completed" && selectedDeal.stage !== "won" && (
                        <button
                          onClick={async () => {
                            await supabase.from("deals").update({ stage: "won", probability: 100 }).eq("id", selectedDeal.id);
                            onUpdate();
                            setSelectedDeal({ ...selectedDeal, stage: "won", probability: 100 });
                          }}
                          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-medium bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 hover:bg-emerald-500/30 transition-all"
                        >
                          <CheckCircle2 className="w-3 h-3" /> Mark as Won
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                  <div>
                    <input ref={agreementFileRef} type="file" accept="application/pdf" className="hidden" onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file || !selectedDeal) return;
                      setCreatingAgreement(true);
                      setAgreementResult(null);
                      try {
                        const storagePath = `agreements/${Date.now()}_${file.name.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
                        const { error: upErr } = await supabase.storage.from(STORAGE_BUCKET).upload(storagePath, file, { contentType: "application/pdf" });
                        if (upErr) throw new Error(upErr.message);

                        const recipients = selectedDeal.contact_email ? [{
                          name: selectedDeal.contact_name || "",
                          email: selectedDeal.contact_email,
                          role: "signer",
                        }] : [];

                        const res = await fetch("/api/agreements", {
                          method: "POST",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({
                            title: `${selectedDeal.company || "Deal"} Agreement`,
                            file_name: file.name,
                            file_size: file.size,
                            file_path: storagePath,
                            deal_id: selectedDeal.id,
                            recipients,
                          }),
                        });
                        if (res.ok) {
                          const { agreement } = await res.json();
                          setLinkedAgreement(agreement);
                          setAgreementResult("Agreement created" + (recipients.length > 0 ? ` with ${selectedDeal.contact_name || selectedDeal.contact_email} as signer` : ""));
                        } else {
                          const err = await res.json().catch(() => ({}));
                          setAgreementResult(`Error: ${err.error || "Failed"}`);
                        }
                      } catch (err: unknown) {
                        setAgreementResult(`Error: ${err instanceof Error ? err.message : String(err)}`);
                      } finally {
                        setCreatingAgreement(false);
                        if (agreementFileRef.current) agreementFileRef.current.value = "";
                      }
                    }} />
                    <button
                      onClick={() => agreementFileRef.current?.click()}
                      disabled={creatingAgreement}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-medium bg-[rgba(255,255,255,0.06)] border border-[rgba(255,255,255,0.08)] text-[rgba(255,255,255,0.85)] hover:bg-[rgba(255,255,255,0.1)] hover:border-[rgba(255,255,255,0.15)] transition-all disabled:opacity-30"
                    >
                      {creatingAgreement ? <Loader2 className="w-3 h-3 animate-spin" /> : <Upload className="w-3 h-3" />}
                      {creatingAgreement ? "Creating..." : "Attach Agreement (PDF)"}
                    </button>
                    <p className="text-[10px] text-[rgba(255,255,255,0.3)] mt-1.5">
                      Upload a PDF to create an agreement linked to this deal.
                      {selectedDeal.contact_email && ` ${selectedDeal.contact_name || selectedDeal.contact_email} will be added as signer.`}
                    </p>
                  </div>
                )}

                {agreementResult && (
                  <div className={cn("mt-2 rounded-lg p-2 text-xs", agreementResult.startsWith("Error") ? "bg-red-500/10 border border-red-500/20 text-red-400" : "bg-emerald-500/10 border border-emerald-500/20 text-emerald-400")}>
                    {agreementResult}
                  </div>
                )}
              </div>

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
