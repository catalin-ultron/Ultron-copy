"use client";

import { useEffect, useState, useCallback } from "react";
import { useSearchParams } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { Integration } from "@/lib/supabase";
import IntegrationCard from "@/components/IntegrationCard";
import {
  Mail,
  Calendar,
  Users,
  Search,
  Shield,
  HardDrive,
  FileText,
  Table,
  Contact,
  Check,
  Loader2,
  ExternalLink,
} from "lucide-react";

type IntegrationDef = {
  provider: string;
  name: string;
  description: string;
  missingMessage: string;
  icon: React.ReactNode;
};

// Non-Google integrations that use API keys
const apiKeyIntegrations: IntegrationDef[] = [
  {
    provider: "apollo",
    name: "Apollo.io",
    description: "Unlock verified lead data and contact info",
    missingMessage: "Without Apollo, Ultron can't look up verified emails or company data for your prospects.",
    icon: <Users className="w-5 h-5 text-[#FFD60A]" />,
  },
  {
    provider: "apify",
    name: "Apify",
    description: "Deep social media scraping and research",
    missingMessage: "Without Apify, Ultron can't scrape LinkedIn profiles, company pages, or social media data.",
    icon: <Search className="w-5 h-5 text-[#34C759]" />,
  },
  {
    provider: "zerobounce",
    name: "ZeroBounce",
    description: "Email verification before outreach",
    missingMessage: "Without ZeroBounce, Ultron can't verify emails before sending, risking bounces and hurting your domain reputation.",
    icon: <Shield className="w-5 h-5 text-[#0098F3]" />,
  },
];

// Google Workspace services
const googleServices = [
  { provider: "gmail", name: "Gmail", description: "Send & read emails", icon: <Mail className="w-4 h-4 text-[#EA4335]" /> },
  { provider: "google_calendar", name: "Calendar", description: "Schedule meetings", icon: <Calendar className="w-4 h-4 text-[#4285F4]" /> },
  { provider: "google_drive", name: "Drive", description: "Access files", icon: <HardDrive className="w-4 h-4 text-[#0F9D58]" /> },
  { provider: "google_docs", name: "Docs", description: "Create documents", icon: <FileText className="w-4 h-4 text-[#4285F4]" /> },
  { provider: "google_sheets", name: "Sheets", description: "Work with spreadsheets", icon: <Table className="w-4 h-4 text-[#0F9D58]" /> },
  { provider: "google_contacts", name: "Contacts", description: "Access contacts", icon: <Contact className="w-4 h-4 text-[#EA4335]" /> },
];

export default function IntegrationsPage() {
  const searchParams = useSearchParams();
  const [integrations, setIntegrations] = useState<Integration[]>([]);
  const [loading, setLoading] = useState(true);
  const [googleConnected, setGoogleConnected] = useState(false);
  const [googleEmail, setGoogleEmail] = useState<string | null>(null);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [disconnectLoading, setDisconnectLoading] = useState(false);
  const [showGoogleSuccess, setShowGoogleSuccess] = useState(false);
  const [showGoogleError, setShowGoogleError] = useState(false);
  const [accessToken, setAccessToken] = useState<string | null>(null);

  useEffect(() => {
    if (searchParams.get("google") === "connected") {
      setShowGoogleSuccess(true);
      window.history.replaceState({}, "", "/dashboard/integrations");
      setTimeout(() => setShowGoogleSuccess(false), 5000);
      // Refetch integrations to pick up the newly connected Google status
      fetchIntegrations();
    }
    if (searchParams.get("google") === "error") {
      setShowGoogleError(true);
      window.history.replaceState({}, "", "/dashboard/integrations");
      setTimeout(() => setShowGoogleError(false), 5000);
    }
  }, [searchParams, fetchIntegrations]);

  const fetchIntegrations = useCallback(async () => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) { setLoading(false); return; }

    setAccessToken(session.access_token);

    // Fetch integrations list from API
    try {
      const res = await fetch("/api/integrations/list", {
        headers: { Authorization: `Bearer ${session.access_token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setGoogleConnected(data.google_connected || false);
        setGoogleEmail(data.google_email || null);
      }
    } catch {
      // fall back to direct query
    }

    // Also get raw integrations for API-key based ones
    const { data } = await supabase.from("integrations").select("*");
    if (data) setIntegrations(data);
    setLoading(false);
  }, []);

  useEffect(() => { fetchIntegrations(); }, [fetchIntegrations]);

  function isConnected(provider: string): boolean {
    return integrations.some((i) => i.provider === provider && i.status === "active");
  }

  async function handleConnect(provider: string, apiKey: string) {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return;
    const existing = integrations.find((i) => i.provider === provider);
    if (existing) {
      await supabase.from("integrations").update({ api_key_encrypted: apiKey, status: "active", updated_at: new Date().toISOString() }).eq("id", existing.id);
    } else {
      await supabase.from("integrations").insert({ user_id: session.user.id, provider, api_key_encrypted: apiKey, status: "active" });
    }
    fetchIntegrations();
  }

  async function handleDisconnect(provider: string) {
    const integration = integrations.find((i) => i.provider === provider);
    if (!integration) return;
    await supabase.from("integrations").update({ status: "invalid", api_key_encrypted: null }).eq("id", integration.id);
    fetchIntegrations();
  }

  async function handleGoogleConnect() {
    setGoogleLoading(true);
    try {
      const res = await fetch("/api/google/auth", {
        headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
      });
      const data = await res.json();
      if (data.url) {
        window.location.href = data.url;
      } else {
        console.error("Google auth error:", data.error);
        setGoogleLoading(false);
      }
    } catch (err) {
      console.error("Google auth error:", err);
      setGoogleLoading(false);
    }
  }

  async function handleGoogleDisconnect() {
    setDisconnectLoading(true);
    try {
      await fetch("/api/google/disconnect", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        },
      });
      setGoogleConnected(false);
      setGoogleEmail(null);
      fetchIntegrations();
    } catch (err) {
      console.error("Google disconnect error:", err);
    }
    setDisconnectLoading(false);
  }

  if (loading) {
    return (
      <div className="p-6 lg:p-8">
        <div className="animate-pulse space-y-4">
          <div className="h-8 bg-[rgba(255,255,255,0.04)] rounded w-40" />
          <div className="h-48 bg-[rgba(255,255,255,0.04)] rounded-xl" />
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[...Array(3)].map((_, i) => <div key={i} className="h-40 bg-[rgba(255,255,255,0.04)] rounded-xl" />)}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 lg:p-8 space-y-6">
      <div>
        <h1 className="text-2xl font-heading font-bold text-white">Integrations</h1>
        <p className="text-[rgba(255,255,255,0.4)] text-sm mt-1">
          Connect your tools so Ultron can act autonomously from Telegram and WhatsApp
        </p>
      </div>

      {/* Google connected success toast */}
      {showGoogleSuccess && (
        <div className="flex items-center gap-3 p-4 rounded-xl bg-[rgba(52,199,89,0.08)] border border-[rgba(52,199,89,0.2)]">
          <Check className="w-5 h-5 text-[#34C759] flex-shrink-0" />
          <div>
            <p className="text-sm font-medium text-white">Google Workspace connected!</p>
            <p className="text-xs text-[rgba(255,255,255,0.5)]">Ultron can now access Gmail, Calendar, Drive, Docs, Sheets, and Contacts.</p>
          </div>
        </div>
      )}

      {/* Google error toast */}
      {showGoogleError && (
        <div className="flex items-center gap-3 p-4 rounded-xl bg-[rgba(255,69,58,0.08)] border border-[rgba(255,69,58,0.2)]">
          <Shield className="w-5 h-5 text-[#FF453A] flex-shrink-0" />
          <div>
            <p className="text-sm font-medium text-white">Google connection failed</p>
            <p className="text-xs text-[rgba(255,255,255,0.5)]">Please try again. Make sure to approve all permissions.</p>
          </div>
        </div>
      )}

      {/* Google Workspace section */}
      <section className="border border-[rgba(255,255,255,0.08)] rounded-xl p-6">
        <div className="flex items-center gap-3 mb-2">
          <div className="w-10 h-10 rounded-xl bg-[rgba(255,255,255,0.04)] border border-[rgba(255,255,255,0.06)] flex items-center justify-center">
            <svg className="w-5 h-5" viewBox="0 0 24 24">
              <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" />
              <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
              <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
              <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
            </svg>
          </div>
          <div>
            <h2 className="text-base font-heading font-semibold text-white">Google Workspace</h2>
            <p className="text-xs text-[rgba(255,255,255,0.4)]">
              One connection gives Ultron access to all Google services
            </p>
          </div>
          {googleConnected && (
            <span className="ml-auto text-xs px-2 py-0.5 rounded-full bg-[rgba(52,199,89,0.1)] text-[#34C759] border border-[rgba(52,199,89,0.2)]">
              Connected
            </span>
          )}
        </div>

        {googleConnected ? (
          <>
            {/* Connected email */}
            {googleEmail && (
              <div className="mb-4 mt-4 px-4 py-3 rounded-xl bg-[rgba(52,199,89,0.05)] border border-[rgba(52,199,89,0.1)]">
                <p className="text-xs text-[rgba(255,255,255,0.5)]">Connected as</p>
                <p className="text-sm text-white font-medium">{googleEmail}</p>
              </div>
            )}

            {/* Service grid */}
            <div className="grid grid-cols-2 md:grid-cols-3 gap-2 mt-4">
              {googleServices.map((svc) => (
                <div
                  key={svc.provider}
                  className="flex items-center gap-2.5 px-3 py-2.5 rounded-lg bg-[rgba(255,255,255,0.02)] border border-[rgba(255,255,255,0.06)]"
                >
                  {svc.icon}
                  <div>
                    <p className="text-xs font-medium text-white">{svc.name}</p>
                    <p className="text-[10px] text-[rgba(255,255,255,0.3)]">{svc.description}</p>
                  </div>
                  <Check className="w-3.5 h-3.5 text-[#34C759] ml-auto flex-shrink-0" />
                </div>
              ))}
            </div>

            {/* Disconnect */}
            <div className="mt-4 pt-4 border-t border-[rgba(255,255,255,0.06)] flex items-center justify-between">
              <span className="text-xs text-[rgba(255,255,255,0.3)]">
                Ultron can send emails, schedule meetings, and access your files
              </span>
              <button
                onClick={handleGoogleDisconnect}
                disabled={disconnectLoading}
                className="text-xs text-[rgba(255,255,255,0.3)] hover:text-[#FF453A] transition-colors"
              >
                {disconnectLoading ? <Loader2 className="w-3 h-3 animate-spin" /> : "Disconnect"}
              </button>
            </div>
          </>
        ) : (
          <>
            {/* Services preview */}
            <div className="grid grid-cols-2 md:grid-cols-3 gap-2 mt-4 mb-4">
              {googleServices.map((svc) => (
                <div
                  key={svc.provider}
                  className="flex items-center gap-2.5 px-3 py-2.5 rounded-lg bg-[rgba(255,255,255,0.01)] border border-[rgba(255,255,255,0.04)] opacity-50"
                >
                  {svc.icon}
                  <div>
                    <p className="text-xs font-medium text-white">{svc.name}</p>
                    <p className="text-[10px] text-[rgba(255,255,255,0.3)]">{svc.description}</p>
                  </div>
                </div>
              ))}
            </div>

            <button
              onClick={handleGoogleConnect}
              disabled={googleLoading}
              className="w-full flex items-center justify-center gap-2 text-sm py-3 px-4 rounded-xl bg-white text-[#1f1f1f] hover:bg-[rgba(255,255,255,0.9)] transition-all font-medium disabled:opacity-40"
            >
              {googleLoading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <>
                  <ExternalLink className="w-4 h-4" />
                  Connect Google Workspace
                </>
              )}
            </button>
            <p className="text-[11px] text-[rgba(255,255,255,0.3)] mt-2 text-center">
              Without Google connected, Ultron can&apos;t send emails, schedule meetings, or access your documents.
            </p>
          </>
        )}
      </section>

      {/* Other integrations */}
      <div>
        <h2 className="text-sm font-heading font-semibold text-[rgba(255,255,255,0.5)] mb-3 uppercase tracking-wider">
          Other Integrations
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {apiKeyIntegrations.map((def) => {
            const connected = isConnected(def.provider);
            return (
              <div key={def.provider}>
                <IntegrationCard
                  provider={def.provider}
                  name={def.name}
                  description={def.description}
                  icon={def.icon}
                  connected={connected}
                  onConnect={(key) => handleConnect(def.provider, key)}
                  onDisconnect={() => handleDisconnect(def.provider)}
                />
                {!connected && (
                  <p className="text-[11px] text-[rgba(255,255,255,0.3)] mt-2 px-1">
                    {def.missingMessage}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
