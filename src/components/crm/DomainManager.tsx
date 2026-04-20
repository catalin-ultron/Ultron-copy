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
        // Auto-expand all domains so senders are immediately visible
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
      {/* Backdrop */}
      <div
        className="fixed inset-0 z-40 bg-black/20"
        onClick={onClose}
      />

      {/* Panel — slides in from right edge */}
      <div className="fixed right-0 top-0 z-50 h-screen w-[400px] bg-white shadow-2xl flex flex-col overflow-hidden border-l border-gray-200">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 bg-white shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-lg bg-blue-50 flex items-center justify-center shrink-0">
              <Globe className="w-3.5 h-3.5 text-blue-600" />
            </div>
            <div>
              <p className="text-sm font-semibold text-gray-900 leading-tight">Sending Domains</p>
              <p className="text-[11px] text-gray-400 leading-tight">Manage domains &amp; senders</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable content */}
        <div className="flex-1 overflow-y-auto bg-gray-50">
          <div className="p-4 space-y-3">

            {/* Add domain form */}
            <div className="bg-white rounded-xl border border-gray-200 p-4">
              <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider mb-2.5">
                Add Sending Domain
              </p>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={newDomain}
                  onChange={(e) => setNewDomain(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && handleAddDomain()}
                  placeholder="yourdomain.com"
                  className="flex-1 bg-gray-50 border border-gray-200 rounded-lg px-3 py-2 text-sm text-gray-900 placeholder:text-gray-400 focus:outline-none focus:border-blue-400 focus:bg-white transition-colors"
                />
                <button
                  onClick={handleAddDomain}
                  disabled={adding || !newDomain.trim()}
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
                >
                  {adding ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                  Add
                </button>
              </div>
            </div>

            {/* Status messages */}
            {error && (
              <div className="flex items-center gap-2 px-3 py-2.5 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                {error}
              </div>
            )}
            {success && (
              <div className="flex items-center gap-2 px-3 py-2.5 rounded-lg bg-green-50 border border-green-200 text-green-700 text-xs">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                {success}
              </div>
            )}

            {/* Domain list */}
            {loading ? (
              <div className="flex items-center justify-center py-12">
                <Loader2 className="w-5 h-5 animate-spin text-gray-400" />
              </div>
            ) : domains.length === 0 ? (
              <div className="bg-white rounded-xl border border-gray-200 p-8 text-center">
                <div className="w-10 h-10 rounded-full bg-gray-100 flex items-center justify-center mx-auto mb-3">
                  <Globe className="w-5 h-5 text-gray-400" />
                </div>
                <p className="text-sm font-semibold text-gray-800 mb-1">No domains yet</p>
                <p className="text-xs text-gray-500">
                  Add a domain above to start sending from your own address.
                </p>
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
                      className="bg-white rounded-xl border border-gray-200 overflow-hidden"
                    >
                      {/* Domain row */}
                      <div className="flex items-center gap-2 px-4 py-3">
                        <button
                          onClick={() => toggleDomain(domainKey)}
                          className="flex items-center gap-2 flex-1 min-w-0 text-left"
                        >
                          {expanded
                            ? <ChevronDown className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                            : <ChevronRight className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                          }
                          <Globe className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                          <span className="text-sm font-semibold text-gray-800 truncate">{d.domain}</span>
                          {isVerified ? (
                            <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded-full text-green-700 bg-green-100 shrink-0">
                              <CheckCircle2 className="w-2.5 h-2.5" /> Verified
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded-full text-amber-700 bg-amber-100 shrink-0">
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
                                className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-400 hover:text-gray-700 transition-colors disabled:opacity-40"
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
                                className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-400 hover:text-gray-700 transition-colors disabled:opacity-40"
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
                            className="p-1.5 rounded-lg hover:bg-red-50 text-gray-300 hover:text-red-500 transition-colors disabled:opacity-40"
                          >
                            {actionLoading === d.domain + "-remove"
                              ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              : <Trash2 className="w-3.5 h-3.5" />
                            }
                          </button>
                        </div>
                      </div>

                      {/* DNS Records (pending only) */}
                      {!isVerified && d.dns_records && d.dns_records.length > 0 && (
                        <div className="mx-4 mb-3 pt-2 border-t border-gray-100">
                          <p className="text-[10px] font-semibold text-gray-500 uppercase tracking-wider mb-1.5">
                            Required DNS Records
                          </p>
                          <div className="space-y-1">
                            {d.dns_records.map((r, i) => (
                              <div key={i} className="flex items-center gap-2 text-[10px] font-mono text-gray-600 bg-gray-50 rounded-lg px-2.5 py-1.5 border border-gray-100">
                                <span className="text-orange-600 font-bold w-10 shrink-0">{r.type}</span>
                                <span className="text-gray-400 w-28 truncate shrink-0">{r.host_name}</span>
                                <span className="flex-1 truncate text-gray-700">{r.value}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Expanded: senders */}
                      {expanded && (
                        <div className="border-t border-gray-100 bg-gray-50/50">
                          {/* Sender rows */}
                          {domainSenders.length > 0 ? (
                            <div className="divide-y divide-gray-100">
                              {domainSenders.map((s) => (
                                <div key={s.id} className="flex items-center gap-3 px-4 py-2.5">
                                  <div className="w-6 h-6 rounded-full bg-blue-100 flex items-center justify-center shrink-0">
                                    <Mail className="w-3 h-3 text-blue-600" />
                                  </div>
                                  <div className="flex-1 min-w-0">
                                    <p className="text-sm font-medium text-gray-800 truncate">{s.sender_email}</p>
                                    {s.sender_name && (
                                      <p className="text-xs text-gray-500 truncate">{s.sender_name}</p>
                                    )}
                                  </div>
                                  <div className="flex items-center gap-1.5 shrink-0">
                                    {s.status === "active" ? (
                                      <span className="text-[10px] font-semibold text-green-700 bg-green-100 px-1.5 py-0.5 rounded-full">Active</span>
                                    ) : (
                                      <button
                                        onClick={() => handleResendVerification(s.id, s.sender_email)}
                                        disabled={!!actionLoading}
                                        title="Resend verification email"
                                        className="text-[10px] font-semibold text-amber-700 bg-amber-100 hover:bg-amber-200 px-1.5 py-0.5 rounded-full transition-colors disabled:opacity-40"
                                      >
                                        {actionLoading === "sender-resend-" + s.id ? "..." : "Pending"}
                                      </button>
                                    )}
                                    <button
                                      onClick={() => !s.is_default && handleSetDefault(s.id, s.sender_email)}
                                      disabled={!!actionLoading || s.is_default}
                                      title={s.is_default ? "Default sender" : "Set as default"}
                                      className={`p-1 rounded-md transition-colors ${s.is_default ? "text-amber-500" : "text-gray-300 hover:text-amber-500 hover:bg-amber-50"} disabled:cursor-default`}
                                    >
                                      <Star className={`w-3.5 h-3.5 ${s.is_default ? "fill-amber-500" : ""}`} />
                                    </button>
                                    <button
                                      onClick={() => handleRemoveSender(s.id, s.sender_email)}
                                      disabled={!!actionLoading}
                                      className="p-1 rounded-md hover:bg-red-50 text-gray-300 hover:text-red-500 transition-colors disabled:opacity-40"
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
                            <p className="px-4 py-3 text-xs text-gray-500">
                              No senders yet. Add one below.
                            </p>
                          )}

                          {/* Add sender inline form */}
                          {addSenderFor === d.id ? (
                            <div className="px-4 pb-3 pt-2 border-t border-gray-100 space-y-2 bg-white">
                              <p className="text-[10px] font-semibold text-gray-500 uppercase tracking-wider">New Sender</p>
                              <div className="flex items-center gap-1.5">
                                <input
                                  type="text"
                                  value={newSenderPrefix}
                                  onChange={(e) => setNewSenderPrefix(e.target.value)}
                                  onKeyDown={(e) => e.key === "Enter" && handleAddSender(d.domain, d.id)}
                                  placeholder="hello"
                                  className="flex-1 bg-gray-50 border border-gray-200 rounded-lg px-2.5 py-1.5 text-sm text-gray-900 placeholder:text-gray-400 focus:outline-none focus:border-blue-400 focus:bg-white transition-colors"
                                  autoFocus
                                />
                                <span className="text-xs text-gray-500 font-mono shrink-0">@{d.domain}</span>
                              </div>
                              <input
                                type="text"
                                value={newSenderName}
                                onChange={(e) => setNewSenderName(e.target.value)}
                                placeholder="Display name (optional)"
                                className="w-full bg-gray-50 border border-gray-200 rounded-lg px-2.5 py-1.5 text-sm text-gray-900 placeholder:text-gray-400 focus:outline-none focus:border-blue-400 focus:bg-white transition-colors"
                              />
                              <div className="flex items-center gap-2">
                                <button
                                  onClick={() => handleAddSender(d.domain, d.id)}
                                  disabled={addingSender || !newSenderPrefix.trim()}
                                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold disabled:opacity-40 transition-colors"
                                >
                                  {addingSender ? <Loader2 className="w-3 h-3 animate-spin" /> : <Send className="w-3 h-3" />}
                                  Add Sender
                                </button>
                                <button
                                  onClick={() => { setAddSenderFor(null); setNewSenderPrefix(""); setNewSenderName(""); }}
                                  className="px-3 py-1.5 rounded-lg text-gray-500 hover:text-gray-800 hover:bg-gray-100 text-xs font-semibold transition-colors"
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
                                className="flex items-center gap-1.5 text-xs text-blue-600 hover:text-blue-800 font-semibold transition-colors disabled:opacity-40 disabled:cursor-not-allowed disabled:text-gray-400"
                              >
                                <Plus className="w-3.5 h-3.5" />
                                Add sender address
                                {!isVerified && <span className="text-gray-400 font-normal">(verify domain first)</span>}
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
                <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
                  <div className="px-4 py-3 border-b border-gray-100">
                    <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">
                      Other Senders
                    </p>
                  </div>
                  <div className="divide-y divide-gray-100">
                    {unlinked.map((s) => (
                      <div key={s.id} className="flex items-center gap-3 px-4 py-2.5">
                        <div className="w-6 h-6 rounded-full bg-gray-100 flex items-center justify-center shrink-0">
                          <Mail className="w-3 h-3 text-gray-500" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-gray-800 truncate">{s.sender_email}</p>
                          {s.sender_name && (
                            <p className="text-xs text-gray-500 truncate">{s.sender_name}</p>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {s.status === "active" ? (
                            <span className="text-[10px] font-semibold text-green-700 bg-green-100 px-1.5 py-0.5 rounded-full">Active</span>
                          ) : (
                            <span className="text-[10px] font-semibold text-amber-700 bg-amber-100 px-1.5 py-0.5 rounded-full">Pending</span>
                          )}
                          <button
                            onClick={() => !s.is_default && handleSetDefault(s.id, s.sender_email)}
                            disabled={!!actionLoading || s.is_default}
                            className={`p-1 rounded-md transition-colors ${s.is_default ? "text-amber-500" : "text-gray-300 hover:text-amber-500 hover:bg-amber-50"} disabled:cursor-default`}
                          >
                            <Star className={`w-3.5 h-3.5 ${s.is_default ? "fill-amber-500" : ""}`} />
                          </button>
                          <button
                            onClick={() => handleRemoveSender(s.id, s.sender_email)}
                            disabled={!!actionLoading}
                            className="p-1 rounded-md hover:bg-red-50 text-gray-300 hover:text-red-500 transition-colors disabled:opacity-40"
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

            {/* Bottom padding */}
            <div className="h-4" />
          </div>
        </div>
      </div>
    </>
  );
}
