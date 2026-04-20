"use client";

import { useState, useCallback, useEffect } from "react";
import { supabase } from "@/lib/supabase";
import {
  Globe,
  CheckCircle2,
  Clock,
  Loader2,
  Plus,
  Trash2,
  Zap,
  RefreshCw,
  AlertCircle,
  X,
  ChevronDown,
  ChevronRight,
  Star,
  Mail,
  Send,
} from "lucide-react";

interface Domain {
  id: string;
  domain: string;
  status: string;
  brevo_authenticated?: boolean;
  dns_records?: Array<{ type: string; host_name: string; value: string }>;
  verified_at?: string;
  created_at: string;
}

interface Sender {
  id: string;
  sender_email: string;
  sender_name: string;
  status: string;
  is_default: boolean;
  brevo_sender_id?: number;
  domain_id?: string | null;
}

export interface DomainManagerProps {
  open: boolean;
  onClose: () => void;
}

const labelClass =
  "text-[10px] text-[rgba(255,255,255,0.6)] uppercase tracking-wider font-heading font-semibold";
const inputClass =
  "w-full bg-[rgba(255,255,255,0.04)] border border-[rgba(255,255,255,0.08)] rounded-lg px-3 py-2 text-[rgba(255,255,255,0.80)] font-body text-sm placeholder:text-[rgba(255,255,255,0.30)] focus:outline-none focus:border-[rgba(255,255,255,0.25)] transition-colors";

async function getAuthHeaders(): Promise<Record<string, string>> {
  const { data: { session } } = await supabase.auth.getSession();
  return {
    "Content-Type": "application/json",
    ...(session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {}),
  };
}

async function domainAction(action: string, params: Record<string, unknown> = {}) {
  const headers = await getAuthHeaders();
  const res = await fetch("/api/mc/brevo/domain", {
    method: "POST",
    headers,
    body: JSON.stringify({ action, params }),
  });
  return res.json();
}

async function dnsAction(action: string, domain: string) {
  const headers = await getAuthHeaders();
  const res = await fetch("/api/mc/brevo/dns", {
    method: "POST",
    headers,
    body: JSON.stringify({ action, params: { domain } }),
  });
  return res.json();
}

async function senderAction(action: string, params: Record<string, unknown> = {}) {
  const headers = await getAuthHeaders();
  const res = await fetch("/api/mc/brevo/senders", {
    method: "POST",
    headers,
    body: JSON.stringify({ action, ...params }),
  });
  return res.json();
}

export default function DomainManager({ open, onClose }: DomainManagerProps) {
  const [domains, setDomains] = useState<Domain[]>([]);
  const [senders, setSenders] = useState<Sender[]>([]);
  const [loading, setLoading] = useState(true);
  const [newDomain, setNewDomain] = useState("");
  const [adding, setAdding] = useState(false);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [expandedDomains, setExpandedDomains] = useState<Set<string>>(new Set());
  const [addSenderFor, setAddSenderFor] = useState<string | null>(null);
  const [newSenderPrefix, setNewSenderPrefix] = useState("");
  const [newSenderName, setNewSenderName] = useState("");
  const [addingSender, setAddingSender] = useState(false);

  const fetchAll = useCallback(async () => {
    setLoading(true);
    try {
      const [domainData, senderData] = await Promise.all([
        domainAction("list"),
        senderAction("list"),
      ]);
      if (domainData.ok) setDomains(domainData.data || []);
      if (senderData.ok) setSenders(senderData.senders || []);
    } catch {
      // silent
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    if (open) fetchAll();
  }, [open, fetchAll]);

  const showError = (msg: string) => {
    setError(msg);
    setTimeout(() => setError(null), 5000);
  };
  const showSuccess = (msg: string) => {
    setSuccess(msg);
    setTimeout(() => setSuccess(null), 4000);
  };

  const handleAddDomain = useCallback(async () => {
    const domain = newDomain.toLowerCase().trim();
    if (!domain) return;
    setAdding(true);
    setError(null);
    const result = await domainAction("add", { domain });
    if (result.ok) {
      setNewDomain("");
      showSuccess(`Domain ${domain} registered. Add DNS records to verify.`);
      fetchAll();
    } else {
      showError(result.error || "Failed to add domain");
    }
    setAdding(false);
  }, [newDomain, fetchAll]);

  const handleVerify = useCallback(async (domain: string) => {
    setActionLoading(domain + "-verify");
    const result = await domainAction("verify", { domain });
    if (result.ok && result.data?.authenticated) {
      showSuccess(`${domain} verified!`);
    } else {
      showError(result.error || `${domain} not yet verified. DNS may still be propagating.`);
    }
    fetchAll();
    setActionLoading(null);
  }, [fetchAll]);

  const handleAutoDns = useCallback(async (domain: string) => {
    setActionLoading(domain + "-dns");
    setError(null);
    const checkResult = await dnsAction("check_zone", domain);
    if (!checkResult.ok || !checkResult.data?.cloudflare) {
      showError(`${domain} is not on Cloudflare. Add DNS records manually.`);
      setActionLoading(null);
      return;
    }
    const setupResult = await dnsAction("auto_setup", domain);
    if (setupResult.ok) {
      showSuccess(`DNS records created for ${domain}! Click Verify to confirm.`);
    } else {
      showError(setupResult.error || "DNS setup failed");
    }
    setActionLoading(null);
  }, []);

  const handleRemoveDomain = useCallback(async (domain: string) => {
    if (!confirm(`Remove ${domain}? You won't be able to send from this domain.`)) return;
    setActionLoading(domain + "-remove");
    await domainAction("remove", { domain });
    fetchAll();
    setActionLoading(null);
  }, [fetchAll]);

  const handleAddSender = useCallback(async (domainName: string, domainId: string) => {
    const prefix = newSenderPrefix.trim();
    if (!prefix) return;
    const email = `${prefix}@${domainName}`;
    setAddingSender(true);
    const result = await senderAction("add", {
      sender_email: email,
      sender_name: newSenderName.trim() || prefix,
      domain_id: domainId,
    });
    if (result.ok) {
      setNewSenderPrefix("");
      setNewSenderName("");
      setAddSenderFor(null);
      showSuccess(`${email} added.`);
      fetchAll();
    } else {
      showError(result.error || "Failed to add sender");
    }
    setAddingSender(false);
  }, [newSenderPrefix, newSenderName, fetchAll]);

  const handleRemoveSender = useCallback(async (senderId: string, email: string) => {
    if (!confirm(`Remove sender ${email}?`)) return;
    setActionLoading("sender-" + senderId);
    await senderAction("remove", { sender_id: senderId });
    showSuccess(`${email} removed.`);
    fetchAll();
    setActionLoading(null);
  }, [fetchAll]);

  const handleSetDefault = useCallback(async (senderId: string, email: string) => {
    setActionLoading("sender-default-" + senderId);
    const result = await senderAction("set_default", { sender_id: senderId });
    if (result.ok) {
      setSenders(prev => prev.map(s => ({ ...s, is_default: s.id === senderId })));
      showSuccess(`${email} set as default sender.`);
    }
    setActionLoading(null);
  }, []);

  const handleResendVerification = useCallback(async (senderId: string, email: string) => {
    setActionLoading("sender-resend-" + senderId);
    const result = await senderAction("resend_verification", { sender_id: senderId });
    if (result.ok) {
      showSuccess(`Verification email sent to ${email}.`);
    } else {
      showError(result.error || "Failed to resend verification");
    }
    setActionLoading(null);
  }, []);

  const toggleDomain = (domainId: string) => {
    setExpandedDomains(prev => {
      const next = new Set(prev);
      if (next.has(domainId)) next.delete(domainId);
      else next.add(domainId);
      return next;
    });
  };

  if (!open) return null;

  return (
    <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 z-40 bg-black/40 backdrop-blur-[2px]"
        onClick={onClose}
      />

      {/* Side panel */}
      <div className="fixed left-0 top-[60px] z-50 h-[calc(100vh-60px)] w-[380px] bg-[#0f0f0f] border-r border-white/10 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-white/[0.07] shrink-0">
          <div className="flex items-center gap-2">
            <Globe className="w-4 h-4 text-[rgba(255,255,255,0.5)]" />
            <p className="text-[13px] font-heading font-semibold text-white">Domain & Sender Manager</p>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded text-[rgba(255,255,255,0.4)] hover:text-white hover:bg-[rgba(255,255,255,0.07)] transition-all"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable content */}
        <div className="flex-1 overflow-y-auto scrollbar-hide">
          <div className="space-y-4 px-4 py-4">
            {/* Description */}
            <p className="text-[11px] text-[rgba(255,255,255,0.45)] leading-relaxed">
              Verify sending domains, then add sender addresses under each domain.
            </p>

            {/* Add domain form */}
            <div className="border border-[rgba(255,255,255,0.08)] rounded-xl p-4 bg-[rgba(255,255,255,0.02)]">
              <label className={labelClass}>Add Sending Domain</label>
              <div className="flex items-center gap-2 mt-2">
                <input
                  type="text"
                  value={newDomain}
                  onChange={(e) => setNewDomain(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && handleAddDomain()}
                  placeholder="acme.com"
                  className={`${inputClass} flex-1`}
                />
                <button
                  onClick={handleAddDomain}
                  disabled={adding || !newDomain.trim()}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[rgba(255,255,255,0.08)] hover:bg-[rgba(255,255,255,0.12)] border border-[rgba(255,255,255,0.1)] text-white text-xs font-heading font-semibold disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
                >
                  {adding ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                  Add
                </button>
              </div>
            </div>

            {/* Status messages */}
            {error && (
              <div className="flex items-center gap-2 px-3 py-2.5 rounded-lg bg-red-500/10 border border-red-500/20 text-red-400 text-[11px]">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                {error}
              </div>
            )}
            {success && (
              <div className="flex items-center gap-2 px-3 py-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-[11px]">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                {success}
              </div>
            )}

            {/* Domain list */}
            {loading ? (
              <div className="flex items-center justify-center py-12">
                <Loader2 className="w-5 h-5 animate-spin text-[rgba(255,255,255,0.40)]" />
              </div>
            ) : domains.length === 0 ? (
              <div className="border border-[rgba(255,255,255,0.08)] rounded-xl p-8 text-center">
                <Globe className="w-7 h-7 text-[rgba(255,255,255,0.12)] mx-auto mb-3" />
                <p className="text-[13px] font-heading font-semibold text-white mb-1.5">No domains yet</p>
                <p className="text-[11px] text-[rgba(255,255,255,0.40)]">
                  Add a domain above to start sending from your own address.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {domains.map((d) => {
                  const isVerified = d.status === "verified" || d.brevo_authenticated;
                  const expanded = expandedDomains.has(d.id || d.domain);
                  const domainSenders = senders.filter(s => s.domain_id === d.id);

                  return (
                    <div
                      key={d.id || d.domain}
                      className="border border-[rgba(255,255,255,0.08)] rounded-xl bg-[rgba(255,255,255,0.02)] overflow-hidden"
                    >
                      {/* Domain row */}
                      <div className="flex items-center gap-2 px-4 py-3">
                        <button
                          onClick={() => toggleDomain(d.id || d.domain)}
                          className="flex items-center gap-2 flex-1 min-w-0 text-left"
                        >
                          {expanded
                            ? <ChevronDown className="w-3.5 h-3.5 text-[rgba(255,255,255,0.35)] shrink-0" />
                            : <ChevronRight className="w-3.5 h-3.5 text-[rgba(255,255,255,0.35)] shrink-0" />
                          }
                          <Globe className="w-3.5 h-3.5 text-[rgba(255,255,255,0.40)] shrink-0" />
                          <span className="text-[12px] font-heading font-semibold text-[rgba(255,255,255,0.85)] truncate">
                            {d.domain}
                          </span>
                          {isVerified ? (
                            <span className="flex items-center gap-1 text-[9px] font-heading font-semibold uppercase tracking-wider px-1.5 py-0.5 rounded-full text-emerald-400 bg-emerald-500/10 shrink-0">
                              <CheckCircle2 className="w-2.5 h-2.5" /> Verified
                            </span>
                          ) : (
                            <span className="flex items-center gap-1 text-[9px] font-heading font-semibold uppercase tracking-wider px-1.5 py-0.5 rounded-full text-amber-400 bg-amber-500/10 shrink-0">
                              <Clock className="w-2.5 h-2.5" /> Pending
                            </span>
                          )}
                        </button>

                        {/* Domain actions */}
                        <div className="flex items-center gap-1 shrink-0">
                          {!isVerified && (
                            <>
                              <button
                                onClick={() => handleAutoDns(d.domain)}
                                disabled={!!actionLoading}
                                title="Auto-setup DNS via Cloudflare"
                                className="p-1.5 rounded-lg hover:bg-[rgba(255,255,255,0.07)] text-[rgba(255,255,255,0.40)] hover:text-white transition-colors disabled:opacity-40"
                              >
                                {actionLoading === d.domain + "-dns"
                                  ? <Loader2 className="w-3 h-3 animate-spin" />
                                  : <Zap className="w-3 h-3" />
                                }
                              </button>
                              <button
                                onClick={() => handleVerify(d.domain)}
                                disabled={!!actionLoading}
                                title="Check verification"
                                className="p-1.5 rounded-lg hover:bg-[rgba(255,255,255,0.07)] text-[rgba(255,255,255,0.40)] hover:text-white transition-colors disabled:opacity-40"
                              >
                                {actionLoading === d.domain + "-verify"
                                  ? <Loader2 className="w-3 h-3 animate-spin" />
                                  : <RefreshCw className="w-3 h-3" />
                                }
                              </button>
                            </>
                          )}
                          <button
                            onClick={() => handleRemoveDomain(d.domain)}
                            disabled={!!actionLoading}
                            className="p-1.5 rounded-lg hover:bg-red-500/10 text-[rgba(255,255,255,0.25)] hover:text-red-400 transition-colors disabled:opacity-40"
                          >
                            {actionLoading === d.domain + "-remove"
                              ? <Loader2 className="w-3 h-3 animate-spin" />
                              : <Trash2 className="w-3 h-3" />
                            }
                          </button>
                        </div>
                      </div>

                      {/* DNS Records (pending only) */}
                      {!isVerified && d.dns_records && d.dns_records.length > 0 && (
                        <div className="mx-4 mb-3 pt-2 border-t border-[rgba(255,255,255,0.05)]">
                          <p className="text-[9px] text-[rgba(255,255,255,0.45)] uppercase tracking-wider font-heading font-semibold mb-1.5">
                            Required DNS Records
                          </p>
                          <div className="space-y-1">
                            {d.dns_records.map((r, i) => (
                              <div key={i} className="flex items-center gap-2 text-[10px] font-mono text-[rgba(255,255,255,0.55)] bg-[rgba(255,255,255,0.02)] rounded px-2 py-1.5">
                                <span className="text-[#DA4E24] font-semibold w-10 shrink-0">{r.type}</span>
                                <span className="text-[rgba(255,255,255,0.35)] w-28 truncate shrink-0">{r.host_name}</span>
                                <span className="flex-1 truncate">{r.value}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Expanded: senders */}
                      {expanded && (
                        <div className="border-t border-[rgba(255,255,255,0.05)] bg-[rgba(255,255,255,0.01)]">
                          {/* Sender rows */}
                          {domainSenders.length > 0 ? (
                            <div className="divide-y divide-[rgba(255,255,255,0.04)]">
                              {domainSenders.map((s) => (
                                <div key={s.id} className="flex items-center gap-2 px-4 py-2.5">
                                  <Mail className="w-3 h-3 text-[rgba(255,255,255,0.30)] shrink-0" />
                                  <div className="flex-1 min-w-0">
                                    <p className="text-[11px] font-body text-[rgba(255,255,255,0.75)] truncate">
                                      {s.sender_email}
                                    </p>
                                    {s.sender_name && (
                                      <p className="text-[10px] text-[rgba(255,255,255,0.35)] truncate">{s.sender_name}</p>
                                    )}
                                  </div>
                                  <div className="flex items-center gap-1 shrink-0">
                                    {s.status === "active" ? (
                                      <span className="text-[9px] font-heading font-semibold uppercase tracking-wide text-emerald-400 bg-emerald-500/10 px-1.5 py-0.5 rounded-full">Active</span>
                                    ) : (
                                      <button
                                        onClick={() => handleResendVerification(s.id, s.sender_email)}
                                        disabled={!!actionLoading}
                                        title="Resend verification email"
                                        className="text-[9px] font-heading font-semibold uppercase tracking-wide text-amber-400 bg-amber-500/10 px-1.5 py-0.5 rounded-full hover:bg-amber-500/20 transition-colors disabled:opacity-40"
                                      >
                                        {actionLoading === "sender-resend-" + s.id ? "..." : "Pending"}
                                      </button>
                                    )}
                                    <button
                                      onClick={() => !s.is_default && handleSetDefault(s.id, s.sender_email)}
                                      disabled={!!actionLoading || s.is_default}
                                      title={s.is_default ? "Default sender" : "Set as default"}
                                      className={`p-1 rounded transition-colors ${s.is_default ? "text-amber-400" : "text-[rgba(255,255,255,0.20)] hover:text-amber-400 hover:bg-[rgba(255,255,255,0.05)]"} disabled:cursor-default`}
                                    >
                                      <Star className={`w-3 h-3 ${s.is_default ? "fill-amber-400" : ""}`} />
                                    </button>
                                    <button
                                      onClick={() => handleRemoveSender(s.id, s.sender_email)}
                                      disabled={!!actionLoading}
                                      className="p-1 rounded hover:bg-red-500/10 text-[rgba(255,255,255,0.20)] hover:text-red-400 transition-colors disabled:opacity-40"
                                    >
                                      {actionLoading === "sender-" + s.id
                                        ? <Loader2 className="w-2.5 h-2.5 animate-spin" />
                                        : <Trash2 className="w-2.5 h-2.5" />
                                      }
                                    </button>
                                  </div>
                                </div>
                              ))}
                            </div>
                          ) : (
                            <p className="px-4 py-3 text-[11px] text-[rgba(255,255,255,0.35)]">
                              No senders yet. Add one below.
                            </p>
                          )}

                          {/* Add sender inline form */}
                          {addSenderFor === d.id ? (
                            <div className="px-4 pb-3 pt-2 border-t border-[rgba(255,255,255,0.05)] space-y-2">
                              <p className={labelClass}>New Sender</p>
                              <div className="flex items-center gap-1">
                                <input
                                  type="text"
                                  value={newSenderPrefix}
                                  onChange={(e) => setNewSenderPrefix(e.target.value)}
                                  onKeyDown={(e) => e.key === "Enter" && handleAddSender(d.domain, d.id)}
                                  placeholder="hello"
                                  className="flex-1 bg-[rgba(255,255,255,0.04)] border border-[rgba(255,255,255,0.08)] rounded-lg px-2.5 py-1.5 text-[rgba(255,255,255,0.80)] font-body text-xs placeholder:text-[rgba(255,255,255,0.25)] focus:outline-none focus:border-[rgba(255,255,255,0.20)] transition-colors"
                                  autoFocus
                                />
                                <span className="text-[11px] text-[rgba(255,255,255,0.35)] font-mono shrink-0">@{d.domain}</span>
                              </div>
                              <input
                                type="text"
                                value={newSenderName}
                                onChange={(e) => setNewSenderName(e.target.value)}
                                placeholder="Display name (optional)"
                                className="w-full bg-[rgba(255,255,255,0.04)] border border-[rgba(255,255,255,0.08)] rounded-lg px-2.5 py-1.5 text-[rgba(255,255,255,0.80)] font-body text-xs placeholder:text-[rgba(255,255,255,0.25)] focus:outline-none focus:border-[rgba(255,255,255,0.20)] transition-colors"
                              />
                              <div className="flex items-center gap-2">
                                <button
                                  onClick={() => handleAddSender(d.domain, d.id)}
                                  disabled={addingSender || !newSenderPrefix.trim()}
                                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[rgba(255,255,255,0.08)] hover:bg-[rgba(255,255,255,0.12)] border border-[rgba(255,255,255,0.1)] text-white text-xs font-heading font-semibold disabled:opacity-40 transition-colors"
                                >
                                  {addingSender ? <Loader2 className="w-3 h-3 animate-spin" /> : <Send className="w-3 h-3" />}
                                  Add Sender
                                </button>
                                <button
                                  onClick={() => { setAddSenderFor(null); setNewSenderPrefix(""); setNewSenderName(""); }}
                                  className="px-3 py-1.5 rounded-lg text-[rgba(255,255,255,0.45)] hover:text-white text-xs font-heading font-semibold transition-colors"
                                >
                                  Cancel
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div className="px-4 pb-3 pt-1.5">
                              <button
                                onClick={() => setAddSenderFor(d.id)}
                                disabled={!isVerified}
                                title={!isVerified ? "Verify domain first" : undefined}
                                className="flex items-center gap-1.5 text-[11px] text-[rgba(255,255,255,0.40)] hover:text-white font-heading font-semibold transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
                              >
                                <Plus className="w-3 h-3" />
                                Add sender address
                                {!isVerified && <span className="text-[rgba(255,255,255,0.25)]">(verify domain first)</span>}
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {/* Unlinked senders (no domain_id) */}
            {(() => {
              const unlinked = senders.filter(s => !s.domain_id);
              if (!unlinked.length) return null;
              return (
                <div className="border border-[rgba(255,255,255,0.08)] rounded-xl bg-[rgba(255,255,255,0.02)] overflow-hidden">
                  <div className="px-4 py-3 border-b border-[rgba(255,255,255,0.05)]">
                    <p className="text-[10px] font-heading font-semibold text-[rgba(255,255,255,0.45)] uppercase tracking-wider">
                      Other Senders
                    </p>
                  </div>
                  <div className="divide-y divide-[rgba(255,255,255,0.04)]">
                    {unlinked.map((s) => (
                      <div key={s.id} className="flex items-center gap-2 px-4 py-2.5">
                        <Mail className="w-3 h-3 text-[rgba(255,255,255,0.30)] shrink-0" />
                        <div className="flex-1 min-w-0">
                          <p className="text-[11px] font-body text-[rgba(255,255,255,0.75)] truncate">{s.sender_email}</p>
                          {s.sender_name && (
                            <p className="text-[10px] text-[rgba(255,255,255,0.35)] truncate">{s.sender_name}</p>
                          )}
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          {s.status === "active" ? (
                            <span className="text-[9px] font-heading font-semibold uppercase tracking-wide text-emerald-400 bg-emerald-500/10 px-1.5 py-0.5 rounded-full">Active</span>
                          ) : (
                            <span className="text-[9px] font-heading font-semibold uppercase tracking-wide text-amber-400 bg-amber-500/10 px-1.5 py-0.5 rounded-full">Pending</span>
                          )}
                          <button
                            onClick={() => !s.is_default && handleSetDefault(s.id, s.sender_email)}
                            disabled={!!actionLoading || s.is_default}
                            className={`p-1 rounded transition-colors ${s.is_default ? "text-amber-400" : "text-[rgba(255,255,255,0.20)] hover:text-amber-400"} disabled:cursor-default`}
                          >
                            <Star className={`w-3 h-3 ${s.is_default ? "fill-amber-400" : ""}`} />
                          </button>
                          <button
                            onClick={() => handleRemoveSender(s.id, s.sender_email)}
                            disabled={!!actionLoading}
                            className="p-1 rounded hover:bg-red-500/10 text-[rgba(255,255,255,0.20)] hover:text-red-400 transition-colors disabled:opacity-40"
                          >
                            <Trash2 className="w-2.5 h-2.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })()}
          </div>
        </div>
      </div>
    </>
  );
}
