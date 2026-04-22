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
  Star,
  Mail,
  Send,
  ChevronDown,
  ChevronRight,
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
      if (domainData.ok) {
        const domainList: Domain[] = domainData.data || [];
        setDomains(domainList);
        setExpandedDomains(new Set(domainList.map((d) => d.id || d.domain)));
      }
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

  const toggleDomain = (key: string) => {
    setExpandedDomains(prev => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  if (!open) return null;

  return (
    <>
      {/* Backdrop — covers only the chat area, not the right sidebar */}
      <div
        className="fixed inset-0 z-40"
        style={{ right: 366 }}
        onClick={onClose}
      />

      {/* Panel — sits between chat and right sidebar */}
      <div
        className="fixed z-50 flex flex-col overflow-hidden rounded-xl border border-white/[0.10] bg-[#1a1a1a] shadow-2xl"
        style={{ right: 374, width: 380, top: 68, bottom: 200 }}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-white/[0.07] shrink-0">
          <div className="flex items-center gap-2">
            <Globe className="w-4 h-4 text-white/50" />
            <p className="text-[13px] font-heading font-semibold text-white">Domain & Sender Manager</p>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-md text-white/40 hover:text-white hover:bg-white/[0.07] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable content */}
        <div className="flex-1 overflow-y-auto scrollbar-hide">
          <div className="space-y-3 px-3 py-3">

            {/* Add domain form */}
            <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3.5">
              <p className="text-[10px] font-heading font-semibold text-white/50 uppercase tracking-wider mb-2">
                Add Sending Domain
              </p>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={newDomain}
                  onChange={(e) => setNewDomain(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && handleAddDomain()}
                  placeholder="acme.com"
                  className="flex-1 bg-white/[0.04] border border-white/[0.08] rounded-lg px-3 py-2 text-sm font-body text-white placeholder:text-white/30 focus:outline-none focus:border-white/25 transition-colors"
                />
                <button
                  onClick={handleAddDomain}
                  disabled={adding || !newDomain.trim()}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/[0.08] hover:bg-white/[0.13] border border-white/10 text-white text-xs font-heading font-semibold disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
                >
                  {adding ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                  Add
                </button>
              </div>
            </div>

            {/* Status messages */}
            {error && (
              <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-red-500/10 border border-red-500/20 text-red-400 text-xs font-body">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                {error}
              </div>
            )}
            {success && (
              <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs font-body">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                {success}
              </div>
            )}

            {/* Domain list */}
            {loading ? (
              <div className="flex items-center justify-center py-10">
                <Loader2 className="w-5 h-5 animate-spin text-white/40" />
              </div>
            ) : domains.length === 0 ? (
              <div className="rounded-xl border border-white/[0.07] p-8 text-center">
                <Globe className="w-7 h-7 text-white/[0.12] mx-auto mb-3" />
                <p className="text-[13px] font-heading font-semibold text-white mb-1">No domains yet</p>
                <p className="text-xs font-body text-white/50">Add a domain above to start sending.</p>
              </div>
            ) : (
              <div className="space-y-2">
                {domains.map((d) => {
                  const isVerified = d.status === "verified" || d.brevo_authenticated;
                  const domainKey = d.id || d.domain;
                  const expanded = expandedDomains.has(domainKey);
                  const domainSenders = senders.filter(s => s.domain_id === d.id);

                  return (
                    <div
                      key={domainKey}
                      className="rounded-xl border border-white/[0.07] bg-white/[0.02] overflow-hidden"
                    >
                      {/* Domain row */}
                      <div className="flex items-center gap-2 px-3.5 py-3">
                        <button
                          onClick={() => toggleDomain(domainKey)}
                          className="flex items-center gap-2 flex-1 min-w-0 text-left"
                        >
                          {expanded
                            ? <ChevronDown className="w-3.5 h-3.5 text-white/40 shrink-0" />
                            : <ChevronRight className="w-3.5 h-3.5 text-white/40 shrink-0" />
                          }
                          <Globe className="w-3.5 h-3.5 text-white/40 shrink-0" />
                          <span className="text-[13px] font-heading font-semibold text-white truncate">{d.domain}</span>
                          {isVerified ? (
                            <span className="inline-flex items-center gap-1 text-[9px] font-heading font-semibold uppercase tracking-wider px-1.5 py-0.5 rounded-full text-emerald-400 bg-emerald-500/10 shrink-0">
                              <CheckCircle2 className="w-2.5 h-2.5" /> Verified
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[9px] font-heading font-semibold uppercase tracking-wider px-1.5 py-0.5 rounded-full text-amber-400 bg-amber-500/10 shrink-0">
                              <Clock className="w-2.5 h-2.5" /> Pending
                            </span>
                          )}
                        </button>

                        <div className="flex items-center gap-0.5 shrink-0">
                          {!isVerified && (
                            <>
                              <button
                                onClick={() => handleAutoDns(d.domain)}
                                disabled={!!actionLoading}
                                title="Auto-setup DNS via Cloudflare"
                                className="p-1.5 rounded-md hover:bg-white/[0.07] text-white/40 hover:text-white transition-colors disabled:opacity-40"
                              >
                                {actionLoading === d.domain + "-dns"
                                  ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  : <Zap className="w-3.5 h-3.5" />
                                }
                              </button>
                              <button
                                onClick={() => handleVerify(d.domain)}
                                disabled={!!actionLoading}
                                title="Check verification"
                                className="p-1.5 rounded-md hover:bg-white/[0.07] text-white/40 hover:text-white transition-colors disabled:opacity-40"
                              >
                                {actionLoading === d.domain + "-verify"
                                  ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  : <RefreshCw className="w-3.5 h-3.5" />
                                }
                              </button>
                            </>
                          )}
                          <button
                            onClick={() => handleRemoveDomain(d.domain)}
                            disabled={!!actionLoading}
                            className="p-1.5 rounded-md hover:bg-red-500/10 text-white/25 hover:text-red-400 transition-colors disabled:opacity-40"
                          >
                            {actionLoading === d.domain + "-remove"
                              ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              : <Trash2 className="w-3.5 h-3.5" />
                            }
                          </button>
                        </div>
                      </div>

                      {/* DNS Records (pending only) */}
                      {(() => {
                        if (isVerified) return null;
                        const validRecords = (d.dns_records || []).filter(
                          (r): r is { type: string; host_name: string; value: string } =>
                            !!r && typeof r.type === "string" && typeof r.host_name === "string" && typeof r.value === "string"
                        );
                        if (validRecords.length === 0) return null;
                        return (
                          <div className="mx-3.5 mb-3 pt-2 border-t border-white/[0.05]">
                            <p className="text-[9px] font-heading font-semibold text-white/40 uppercase tracking-wider mb-1.5">
                              Required DNS Records
                            </p>
                            <div className="space-y-1">
                              {validRecords.map((r, i) => (
                                <div key={i} className="flex items-center gap-2 text-[10px] font-mono bg-white/[0.02] rounded-lg px-2.5 py-1.5 border border-white/[0.05]">
                                  <span className="text-[#DA4E24] font-bold w-10 shrink-0">{r.type}</span>
                                  <span className="text-white/35 w-28 truncate shrink-0">{r.host_name}</span>
                                  <span className="flex-1 truncate text-white/60">{r.value}</span>
                                </div>
                              ))}
                            </div>
                          </div>
                        );
                      })()}

                      {/* Expanded: senders */}
                      {expanded && (
                        <div className="border-t border-white/[0.05]">
                          {domainSenders.length > 0 ? (
                            <div className="divide-y divide-white/[0.04]">
                              {domainSenders.map((s) => (
                                <div key={s.id} className="flex items-center gap-2.5 px-3.5 py-2.5">
                                  <Mail className="w-3.5 h-3.5 text-white/35 shrink-0" />
                                  <div className="flex-1 min-w-0">
                                    <p className="text-[12px] font-body text-white truncate">{s.sender_email}</p>
                                    {s.sender_name && (
                                      <p className="text-[10px] font-body text-white/50 truncate">{s.sender_name}</p>
                                    )}
                                  </div>
                                  <div className="flex items-center gap-1 shrink-0">
                                    {s.status === "active" ? (
                                      <span className="text-[9px] font-heading font-semibold uppercase tracking-wide text-emerald-400 bg-emerald-500/10 px-1.5 py-0.5 rounded-full">Active</span>
                                    ) : (
                                      <button
                                        onClick={() => handleResendVerification(s.id, s.sender_email)}
                                        disabled={!!actionLoading}
                                        title="Resend verification"
                                        className="text-[9px] font-heading font-semibold uppercase tracking-wide text-amber-400 bg-amber-500/10 hover:bg-amber-500/20 px-1.5 py-0.5 rounded-full transition-colors disabled:opacity-40"
                                      >
                                        {actionLoading === "sender-resend-" + s.id ? "..." : "Pending"}
                                      </button>
                                    )}
                                    <button
                                      onClick={() => !s.is_default && handleSetDefault(s.id, s.sender_email)}
                                      disabled={!!actionLoading || s.is_default}
                                      title={s.is_default ? "Default sender" : "Set as default"}
                                      className={`p-1 rounded transition-colors ${s.is_default ? "text-amber-400" : "text-white/20 hover:text-amber-400 hover:bg-white/[0.05]"} disabled:cursor-default`}
                                    >
                                      <Star className={`w-3.5 h-3.5 ${s.is_default ? "fill-amber-400" : ""}`} />
                                    </button>
                                    <button
                                      onClick={() => handleRemoveSender(s.id, s.sender_email)}
                                      disabled={!!actionLoading}
                                      className="p-1 rounded hover:bg-red-500/10 text-white/20 hover:text-red-400 transition-colors disabled:opacity-40"
                                    >
                                      {actionLoading === "sender-" + s.id
                                        ? <Loader2 className="w-3 h-3 animate-spin" />
                                        : <Trash2 className="w-3 h-3" />
                                      }
                                    </button>
                                  </div>
                                </div>
                              ))}
                            </div>
                          ) : (
                            <p className="px-3.5 py-3 text-xs font-body text-white/50">
                              No senders yet. Add one below.
                            </p>
                          )}

                          {/* Add sender inline form */}
                          {addSenderFor === d.id ? (
                            <div className="px-3.5 pb-3 pt-2 border-t border-white/[0.05] space-y-2">
                              <p className="text-[9px] font-heading font-semibold text-white/50 uppercase tracking-wider">New Sender</p>
                              <div className="flex items-center gap-1.5">
                                <input
                                  type="text"
                                  value={newSenderPrefix}
                                  onChange={(e) => setNewSenderPrefix(e.target.value)}
                                  onKeyDown={(e) => e.key === "Enter" && handleAddSender(d.domain, d.id)}
                                  placeholder="hello"
                                  className="flex-1 bg-white/[0.04] border border-white/[0.08] rounded-lg px-2.5 py-1.5 text-sm font-body text-white placeholder:text-white/25 focus:outline-none focus:border-white/20 transition-colors"
                                  autoFocus
                                />
                                <span className="text-xs font-mono text-white/40 shrink-0">@{d.domain}</span>
                              </div>
                              <input
                                type="text"
                                value={newSenderName}
                                onChange={(e) => setNewSenderName(e.target.value)}
                                placeholder="Display name (optional)"
                                className="w-full bg-white/[0.04] border border-white/[0.08] rounded-lg px-2.5 py-1.5 text-sm font-body text-white placeholder:text-white/25 focus:outline-none focus:border-white/20 transition-colors"
                              />
                              <div className="flex items-center gap-2">
                                <button
                                  onClick={() => handleAddSender(d.domain, d.id)}
                                  disabled={addingSender || !newSenderPrefix.trim()}
                                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/[0.08] hover:bg-white/[0.13] border border-white/10 text-white text-xs font-heading font-semibold disabled:opacity-40 transition-colors"
                                >
                                  {addingSender ? <Loader2 className="w-3 h-3 animate-spin" /> : <Send className="w-3 h-3" />}
                                  Add Sender
                                </button>
                                <button
                                  onClick={() => { setAddSenderFor(null); setNewSenderPrefix(""); setNewSenderName(""); }}
                                  className="px-3 py-1.5 rounded-lg text-white/40 hover:text-white text-xs font-heading font-semibold transition-colors"
                                >
                                  Cancel
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div className="px-3.5 pb-3 pt-1.5">
                              <button
                                onClick={() => setAddSenderFor(d.id)}
                                disabled={!isVerified}
                                title={!isVerified ? "Verify domain first" : undefined}
                                className="flex items-center gap-1.5 text-xs font-heading font-semibold text-white/50 hover:text-white transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
                              >
                                <Plus className="w-3.5 h-3.5" />
                                Add sender address
                                {!isVerified && <span className="text-white/25 font-normal">(verify domain first)</span>}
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
                <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] overflow-hidden">
                  <div className="px-3.5 py-2.5 border-b border-white/[0.05]">
                    <p className="text-[9px] font-heading font-semibold text-white/40 uppercase tracking-wider">
                      Other Senders
                    </p>
                  </div>
                  <div className="divide-y divide-white/[0.04]">
                    {unlinked.map((s) => (
                      <div key={s.id} className="flex items-center gap-2.5 px-3.5 py-2.5">
                        <Mail className="w-3.5 h-3.5 text-white/35 shrink-0" />
                        <div className="flex-1 min-w-0">
                          <p className="text-[12px] font-body text-white truncate">{s.sender_email}</p>
                          {s.sender_name && (
                            <p className="text-[10px] font-body text-white/50 truncate">{s.sender_name}</p>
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
                            className={`p-1 rounded transition-colors ${s.is_default ? "text-amber-400" : "text-white/20 hover:text-amber-400"} disabled:cursor-default`}
                          >
                            <Star className={`w-3.5 h-3.5 ${s.is_default ? "fill-amber-400" : ""}`} />
                          </button>
                          <button
                            onClick={() => handleRemoveSender(s.id, s.sender_email)}
                            disabled={!!actionLoading}
                            className="p-1 rounded hover:bg-red-500/10 text-white/20 hover:text-red-400 transition-colors disabled:opacity-40"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })()}

            <div className="h-2" />
          </div>
        </div>
      </div>
    </>
  );
}
