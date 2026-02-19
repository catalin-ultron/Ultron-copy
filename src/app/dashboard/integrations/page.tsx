"use client";

import { useEffect, useState, useCallback } from "react";
import { useSearchParams } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { Integration } from "@/lib/supabase";
import IntegrationCard from "@/components/IntegrationCard";
import { cn } from "@/lib/utils";
import {
  Users,
  Search,
  Shield,
  FileText,
  Check,
  Hash,
  CreditCard,
  Zap,
  Database,
} from "lucide-react";

type IntegrationDef = {
  provider: string;
  name: string;
  description: string;
  missingMessage: string;
  icon: React.ReactNode;
  category: string;
  accentColor: string;
};

// Non-Google integrations that use API keys
const apiKeyIntegrations: IntegrationDef[] = [
  {
    provider: "apollo",
    name: "Apollo.io",
    description: "Unlock verified lead data and contact info",
    missingMessage: "Without Apollo, Ultron can't look up verified emails or company data for your prospects.",
    icon: <Users className="w-5 h-5 text-[#FFD60A]" />,
    category: "AI Tools",
    accentColor: "#FFD60A",
  },
  {
    provider: "apify",
    name: "Apify",
    description: "Deep social media scraping and research",
    missingMessage: "Without Apify, Ultron can't scrape LinkedIn profiles, company pages, or social media data.",
    icon: <Search className="w-5 h-5 text-[#34C759]" />,
    category: "AI Tools",
    accentColor: "#34C759",
  },
  {
    provider: "zerobounce",
    name: "ZeroBounce",
    description: "Email verification before outreach",
    missingMessage: "Without ZeroBounce, Ultron can't verify emails before sending, risking bounces and hurting your domain reputation.",
    icon: <Shield className="w-5 h-5 text-[#0098F3]" />,
    category: "AI Tools",
    accentColor: "#0098F3",
  },
];

// Placeholder "coming soon" integrations
type PlaceholderDef = {
  provider: string;
  name: string;
  description: string;
  icon: React.ReactNode;
  category: string;
  accentColor: string;
};

const placeholderIntegrations: PlaceholderDef[] = [
  {
    provider: "slack",
    name: "Slack",
    description: "Send messages and get notifications in Slack channels",
    icon: <Hash className="w-5 h-5 text-[#E01E5A]" />,
    accentColor: "#E01E5A",
    category: "Communication",
  },
  {
    provider: "hubspot",
    name: "HubSpot",
    description: "Sync contacts, deals, and activities with HubSpot CRM",
    icon: <Database className="w-5 h-5 text-[#FF7A59]" />,
    accentColor: "#FF7A59",
    category: "CRM",
  },
  {
    provider: "notion",
    name: "Notion",
    description: "Create and manage docs and databases in Notion",
    icon: <FileText className="w-5 h-5 text-white" />,
    accentColor: "#FFFFFF",
    category: "Storage",
  },
  {
    provider: "salesforce",
    name: "Salesforce",
    description: "Connect your Salesforce CRM for deal and contact sync",
    icon: <Users className="w-5 h-5 text-[#00A1E0]" />,
    accentColor: "#00A1E0",
    category: "CRM",
  },
  {
    provider: "zapier",
    name: "Zapier",
    description: "Automate workflows by connecting to 5,000+ apps",
    icon: <Zap className="w-5 h-5 text-[#FF4A00]" />,
    accentColor: "#FF4A00",
    category: "Automation",
  },
  {
    provider: "stripe",
    name: "Stripe",
    description: "Track payments, invoices, and subscription data",
    icon: <CreditCard className="w-5 h-5 text-[#635BFF]" />,
    accentColor: "#635BFF",
    category: "Automation",
  },
];

const categories = ["All", "AI Tools", "Communication", "CRM", "Storage", "Automation"];

export default function IntegrationsPage() {
  const searchParams = useSearchParams();
  const [integrations, setIntegrations] = useState<Integration[]>([]);
  const [loading, setLoading] = useState(true);
  const [googleConnected, setGoogleConnected] = useState(false);
  const [googleEmail, setGoogleEmail] = useState<string | null>(null);
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const [googleLoading, setGoogleLoading] = useState(false);
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const [disconnectLoading, setDisconnectLoading] = useState(false);
  const [showGoogleSuccess, setShowGoogleSuccess] = useState(false);
  const [showGoogleError, setShowGoogleError] = useState(false);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [activeCategory, setActiveCategory] = useState("All");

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

  // Category filtering (visual only)
  const googleCategory = "Communication";
  const showGoogle = activeCategory === "All" || activeCategory === googleCategory;
  const filteredApiKey = apiKeyIntegrations.filter(
    (def) => activeCategory === "All" || def.category === activeCategory
  );
  const filteredPlaceholders = placeholderIntegrations.filter(
    (def) => activeCategory === "All" || def.category === activeCategory
  );

  if (loading) {
    return (
      <div className="p-6 lg:p-8">
        <div className="animate-pulse space-y-6">
          <div className="space-y-2">
            <div className="h-9 bg-[rgba(255,255,255,0.04)] rounded-lg w-64" />
            <div className="h-5 bg-[rgba(255,255,255,0.04)] rounded w-96" />
          </div>
          <div className="flex gap-2">
            {[...Array(6)].map((_, i) => (
              <div key={i} className="h-9 w-24 bg-[rgba(255,255,255,0.04)] rounded-full" />
            ))}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[...Array(6)].map((_, i) => (
              <div key={i} className="h-44 bg-[rgba(255,255,255,0.04)] rounded-xl" />
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 lg:p-8 space-y-6">
      {/* Page header */}
      <div>
        <h1 className="text-3xl font-heading font-bold text-white">
          Available Integrations
        </h1>
        <p className="text-[rgba(255,255,255,0.4)] text-sm mt-1">
          Connect your tools so Ultron can act autonomously across your workflow
        </p>
      </div>

      {/* Toast notifications */}
      {showGoogleSuccess && (
        <div className="flex items-center gap-3 p-4 rounded-xl bg-[rgba(52,199,89,0.08)] border border-[rgba(52,199,89,0.2)]">
          <Check className="w-5 h-5 text-[#34C759] flex-shrink-0" />
          <div>
            <p className="text-sm font-medium text-white">Google Workspace connected!</p>
            <p className="text-xs text-[rgba(255,255,255,0.5)]">Ultron can now access Gmail, Calendar, Drive, Docs, Sheets, and Contacts.</p>
          </div>
        </div>
      )}

      {showGoogleError && (
        <div className="flex items-center gap-3 p-4 rounded-xl bg-[rgba(255,69,58,0.08)] border border-[rgba(255,69,58,0.2)]">
          <Shield className="w-5 h-5 text-[#FF453A] flex-shrink-0" />
          <div>
            <p className="text-sm font-medium text-white">Google connection failed</p>
            <p className="text-xs text-[rgba(255,255,255,0.5)]">Please try again. Make sure to approve all permissions.</p>
          </div>
        </div>
      )}

      {/* Category filter pills */}
      <div className="flex items-center gap-2 flex-wrap">
        {categories.map((cat) => (
          <button
            key={cat}
            onClick={() => setActiveCategory(cat)}
            className={cn(
              activeCategory === cat ? "pill-active" : "pill"
            )}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Unified integration cards grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Google Workspace card */}
        {showGoogle && (
          <IntegrationCard
            provider="google_workspace"
            name="Google Workspace"
            description="Gmail, Calendar, Drive, Docs, Sheets & Contacts in one connection"
            icon={
              <svg className="w-5 h-5" viewBox="0 0 24 24">
                <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" />
                <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
              </svg>
            }
            connected={googleConnected}
            isOAuth={true}
            accentColor="#4285F4"
            statusLabel={googleConnected && googleEmail ? googleEmail : undefined}
            onConnect={async () => {}}
            onDisconnect={handleGoogleDisconnect}
            onOAuthConnect={handleGoogleConnect}
          />
        )}

        {/* API key integrations */}
        {filteredApiKey.map((def) => {
          const connected = isConnected(def.provider);
          return (
            <IntegrationCard
              key={def.provider}
              provider={def.provider}
              name={def.name}
              description={def.description}
              icon={def.icon}
              connected={connected}
              accentColor={def.accentColor}
              onConnect={(key) => handleConnect(def.provider, key)}
              onDisconnect={() => handleDisconnect(def.provider)}
            />
          );
        })}

        {/* Placeholder "coming soon" integrations */}
        {filteredPlaceholders.map((def) => (
          <IntegrationCard
            key={def.provider}
            provider={def.provider}
            name={def.name}
            description={def.description}
            icon={def.icon}
            connected={false}
            comingSoon={true}
            accentColor={def.accentColor}
            onConnect={async () => {}}
            onDisconnect={async () => {}}
          />
        ))}
      </div>
    </div>
  );
}
