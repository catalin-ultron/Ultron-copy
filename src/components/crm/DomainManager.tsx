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

export default function DomainManager() {
  const [domains, setDomains] = useState<Domain[]>([]);
  const [loading, setLoading] = useState(true);
  const [newDomain, setNewDomain] = useState("");
  const [adding, setAdding] = useState(false);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const fetchDomains = useCallback(async () => {
    setLoading(true);
    try {
      const data = await domainAction("list");
      if (data.ok) setDomains(data.data || []);
    } catch {
      // silent
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    fetchDomains();
  }, [fetchDomains]);

  const handleAdd = useCallback(async () => {
    const domain = newDomain.toLowerCase().trim();
    if (!domain) return;
    setAdding(true);
    setError(null);

    const result = await domainAction("add", { domain });
    if (result.ok) {
      setNewDomain("");
      setSuccess(`Domain ${domain} registered. DNS records need to be added.`);
      setTimeout(() => setSuccess(null), 5000);
      fetchDomains();
    } else {
      setError(result.error || "Failed to add domain");
    }
    setAdding(false);
  }, [newDomain, fetchDomains]);

  const handleVerify = useCallback(async (domain: string) => {
    setActionLoading(domain + "-verify");
    const result = await domainAction("verify", { domain });
    if (result.ok && result.data?.authenticated) {
      setSuccess(`${domain} verified successfully!`);
      setTimeout(() => setSuccess(null), 3000);
    } else {
      setError(result.error || `${domain} not yet verified. DNS may still be propagating.`);
      setTimeout(() => setError(null), 5000);
    }
    fetchDomains();
    setActionLoading(null);
  }, [fetchDomains]);

  const handleAutoDns = useCallback(async (domain: string) => {
    setActionLoading(domain + "-dns");
    setError(null);

    // First check if domain is on Cloudflare
    const checkResult = await dnsAction("check_zone", domain);
    if (!checkResult.ok || !checkResult.data?.cloudflare) {
      setError(`${domain} is not on Cloudflare. Add DNS records manually.`);
      setTimeout(() => setError(null), 5000);
      setActionLoading(null);
      return;
    }

    // Auto-setup DNS
    const setupResult = await dnsAction("auto_setup", domain);
    if (setupResult.ok) {
      setSuccess(`DNS records created for ${domain}! Click Verify to confirm.`);
      setTimeout(() => setSuccess(null), 5000);
    } else {
      setError(setupResult.error || "DNS setup failed");
      setTimeout(() => setError(null), 5000);
    }
    setActionLoading(null);
  }, []);

  const handleRemove = useCallback(async (domain: string) => {
    if (!confirm(`Remove ${domain}? You won't be able to send from this domain anymore.`)) return;
    setActionLoading(domain + "-remove");
    await domainAction("remove", { domain });
    fetchDomains();
    setActionLoading(null);
  }, [fetchDomains]);

  return (
    <div className="space-y-4 px-5 py-4">
      {/* Header */}
      <p className="text-[12px] text-[rgba(255,255,255,0.50)] leading-relaxed">
        Verify your sending domains to send emails from your own address via Brevo.
      </p>

      {/* Add domain form */}
      <div className="border border-[rgba(255,255,255,0.08)] rounded-xl p-4 bg-[rgba(255,255,255,0.02)]">
        <label className={labelClass}>Add Sending Domain</label>
        <div className="flex items-center gap-2 mt-2">
          <input
            type="text"
            value={newDomain}
            onChange={(e) => setNewDomain(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleAdd()}
            placeholder="acme.com"
            className={`${inputClass} flex-1`}
          />
          <button
            onClick={handleAdd}
            disabled={adding || !newDomain.trim()}
            className="flex items-center gap-2 px-4 py-2 rounded-lg bg-[rgba(255,255,255,0.08)] hover:bg-[rgba(255,255,255,0.12)] border border-[rgba(255,255,255,0.1)] text-white text-xs font-heading font-semibold disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
          >
            {adding ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
            Add Domain
          </button>
        </div>
      </div>

      {/* Status messages */}
      {error && (
        <div className="flex items-center gap-2 px-4 py-3 rounded-lg bg-red-500/10 border border-red-500/20 text-red-400 text-sm">
          <AlertCircle className="w-4 h-4 shrink-0" />
          {error}
        </div>
      )}
      {success && (
        <div className="flex items-center gap-2 px-4 py-3 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-sm">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          {success}
        </div>
      )}

      {/* Domain list */}
      {loading ? (
        <div className="flex items-center justify-center py-16">
          <Loader2 className="w-5 h-5 animate-spin text-[rgba(255,255,255,0.60)]" />
        </div>
      ) : domains.length === 0 ? (
        <div className="border border-[rgba(255,255,255,0.08)] rounded-xl p-8 text-center">
          <Globe className="w-7 h-7 text-[rgba(255,255,255,0.15)] mx-auto mb-3" />
          <p className="text-[13px] font-heading font-semibold text-white mb-1.5">No domains configured</p>
          <p className="text-[12px] text-[rgba(255,255,255,0.45)] max-w-xs mx-auto">
            Add a sending domain above to start. DNS verification is required.
          </p>
        </div>
      ) : (
        <div className="grid gap-3">
          {domains.map((d) => {
            const isVerified = d.status === "verified" || d.brevo_authenticated;
            return (
              <div
                key={d.id || d.domain}
                className="border border-[rgba(255,255,255,0.08)] rounded-xl p-4 bg-[rgba(255,255,255,0.02)] hover:border-[rgba(255,255,255,0.15)] transition-colors"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex items-center gap-2.5 flex-1 min-w-0">
                    <Globe className="w-4 h-4 text-[rgba(255,255,255,0.40)] shrink-0" />
                    <span className="text-sm font-heading font-semibold text-[rgba(255,255,255,0.85)] truncate">
                      {d.domain}
                    </span>
                    {isVerified ? (
                      <span className="flex items-center gap-1 text-[10px] font-heading font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full text-emerald-400 bg-emerald-500/10 shrink-0">
                        <CheckCircle2 className="w-3 h-3" /> Verified
                      </span>
                    ) : (
                      <span className="flex items-center gap-1 text-[10px] font-heading font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full text-amber-400 bg-amber-500/10 shrink-0">
                        <Clock className="w-3 h-3" /> Pending
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {!isVerified && (
                      <>
                        <button
                          onClick={() => handleAutoDns(d.domain)}
                          disabled={!!actionLoading}
                          className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[rgba(255,255,255,0.06)] hover:bg-[rgba(255,255,255,0.10)] border border-[rgba(255,255,255,0.08)] text-[rgba(255,255,255,0.70)] text-xs font-heading font-semibold transition-colors disabled:opacity-40 whitespace-nowrap"
                          title="Auto-setup DNS via Cloudflare"
                        >
                          {actionLoading === d.domain + "-dns" ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <Zap className="w-3 h-3" />
                          )}
                          Auto DNS
                        </button>
                        <button
                          onClick={() => handleVerify(d.domain)}
                          disabled={!!actionLoading}
                          className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[rgba(255,255,255,0.06)] hover:bg-[rgba(255,255,255,0.10)] border border-[rgba(255,255,255,0.08)] text-[rgba(255,255,255,0.70)] hover:text-white text-xs font-heading font-semibold transition-colors disabled:opacity-40 whitespace-nowrap"
                        >
                          {actionLoading === d.domain + "-verify" ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <RefreshCw className="w-3 h-3" />
                          )}
                          Verify
                        </button>
                      </>
                    )}
                    <button
                      onClick={() => handleRemove(d.domain)}
                      disabled={!!actionLoading}
                      className="p-1.5 rounded-lg hover:bg-red-500/10 text-[rgba(255,255,255,0.30)] hover:text-red-400 transition-colors disabled:opacity-40"
                    >
                      {actionLoading === d.domain + "-remove" ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <Trash2 className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>

                {/* DNS Records (show for pending domains) */}
                {!isVerified && d.dns_records && d.dns_records.length > 0 && (
                  <div className="mt-3 pt-3 border-t border-[rgba(255,255,255,0.06)]">
                    <p className="text-[10px] text-[rgba(255,255,255,0.50)] uppercase tracking-wider font-heading font-semibold mb-2">
                      Required DNS Records
                    </p>
                    <div className="space-y-1">
                      {d.dns_records.map((r, i) => (
                        <div key={i} className="flex items-center gap-3 text-[11px] font-mono text-[rgba(255,255,255,0.60)] bg-[rgba(255,255,255,0.02)] rounded px-2 py-1.5">
                          <span className="text-[#DA4E24] font-semibold w-12">{r.type}</span>
                          <span className="text-[rgba(255,255,255,0.40)] w-40 truncate">{r.host_name}</span>
                          <span className="flex-1 truncate">{r.value}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
