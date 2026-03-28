"use client";

import { useEffect, useState, useCallback } from "react";
import { useSearchParams } from "next/navigation";
import { supabase } from "@/lib/supabase";
import IntegrationCard from "@/components/IntegrationCard";
import {
  Users,
  Search,
  Shield,
  FileText,
  Check,
  CreditCard,
  Database,
  AlertCircle,
  Mail,
  Calendar,
  Workflow,
  MessageSquare,
} from "lucide-react";

type IntegrationDef = {
  provider: string;
  name: string;
  description: string;
  icon: React.ReactNode;
  category: string;
  inputPlaceholder?: string;
  secondInputPlaceholder?: string;
};

// API key integrations — validated on save
const apiKeyIntegrations: IntegrationDef[] = [
  {
    provider: "apollo",
    name: "Apollo.io",
    description: "Unlock verified lead data and contact info",
    icon: <Users className="w-5 h-5 text-white" />,
    category: "AI Tools",
  },
  {
    provider: "apify",
    name: "Apify",
    description: "Deep social media scraping and research",
    icon: <Search className="w-5 h-5 text-white" />,
    category: "AI Tools",
  },
  {
    provider: "zerobounce",
    name: "ZeroBounce",
    description: "Email verification before outreach",
    icon: <Shield className="w-5 h-5 text-white" />,
    category: "AI Tools",
  },
  {
    provider: "hubspot",
    name: "HubSpot",
    description: "Sync contacts, deals, and activities with HubSpot CRM",
    icon: <Database className="w-5 h-5 text-white" />,
    category: "CRM",
    inputPlaceholder: "Enter private app access token",
  },
  {
    provider: "mailchimp",
    name: "Mailchimp",
    description: "Email campaigns, audiences, and automation",
    icon: <Mail className="w-5 h-5 text-white" />,
    category: "Communication",
    inputPlaceholder: "Enter API key (e.g. abc123-us21)",
  },
  {
    provider: "n8n",
    name: "n8n",
    description: "List, trigger, and monitor your n8n workflows",
    icon: <Workflow className="w-5 h-5 text-white" />,
    category: "Automation",
    inputPlaceholder: "n8n instance URL (e.g. https://your-name.app.n8n.cloud)",
    secondInputPlaceholder: "API key (Settings > API in n8n)",
  },
  {
    provider: "stripe",
    name: "Stripe",
    description: "Track payments, invoices, and subscription revenue",
    icon: <CreditCard className="w-5 h-5 text-white" />,
    category: "Automation",
    inputPlaceholder: "sk_live_... or sk_test_...",
  },
];

// OAuth integrations (not API key based)
const oauthIntegrations: IntegrationDef[] = [
  {
    provider: "notion",
    name: "Notion",
    description: "Create and manage docs and databases in Notion",
    icon: <FileText className="w-5 h-5 text-white" />,
    category: "Storage",
  },
  {
    provider: "slack",
    name: "Slack",
    description: "Send messages, search history, and manage channels",
    icon: <MessageSquare className="w-5 h-5 text-white" />,
    category: "Communication",
  },
];

// Placeholder "coming soon" integrations
const placeholderIntegrations: IntegrationDef[] = [
  {
    provider: "salesforce",
    name: "Salesforce",
    description: "Connect your Salesforce CRM for deal and contact sync",
    icon: <Users className="w-5 h-5 text-white" />,
    category: "CRM",
  },
];

const categories = ["All", "AI Tools", "Communication", "CRM", "Storage", "Automation"];

// Connected providers state from API
type ConnectedProvider = {
  provider: string;
  status: string;
  metadata: Record<string, unknown> | null;
};

export default function IntegrationsPage() {
  const searchParams = useSearchParams();
  const [connectedProviders, setConnectedProviders] = useState<ConnectedProvider[]>([]);
  const [loading, setLoading] = useState(true);
  const [googleEmail, setGoogleEmail] = useState<string | null>(null);
  const [showGoogleSuccess, setShowGoogleSuccess] = useState(false);
  const [showGoogleError, setShowGoogleError] = useState(false);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [activeCategory, setActiveCategory] = useState("All");

  const fetchIntegrations = useCallback(async () => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) { setLoading(false); return; }

    setAccessToken(session.access_token);

    try {
      const res = await fetch("/api/integrations/list", {
        headers: { Authorization: `Bearer ${session.access_token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setGoogleEmail(data.google_email || null);
        // Use the API response as single source of truth for all providers
        setConnectedProviders(data.integrations || []);
      }
    } catch (err) {
      console.error("[Integrations] Fetch error:", err);
    }

    setLoading(false);
  }, []);

  // Handle Google OAuth redirect query params
  useEffect(() => {
    const connected = searchParams.get("connected");
    if (connected) {
      setShowGoogleSuccess(true);
      // Re-fetch to get updated integration list
      fetchIntegrations();
      window.history.replaceState({}, "", "/dashboard/integrations");
      setTimeout(() => setShowGoogleSuccess(false), 5000);
    }
    if (searchParams.get("google") === "error") {
      setShowGoogleError(true);
      window.history.replaceState({}, "", "/dashboard/integrations");
      setTimeout(() => setShowGoogleError(false), 5000);
    }
  }, [searchParams, fetchIntegrations]);

  // Fetch on mount + listen for auth state changes (session may initialize async after redirect)
  useEffect(() => {
    fetchIntegrations();

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_IN" || event === "TOKEN_REFRESHED" || event === "INITIAL_SESSION") {
        fetchIntegrations();
      }
    });

    // Listen for OAuth popup success
    function handleOAuthMessage(e: MessageEvent) {
      try {
        const data = typeof e.data === "string" ? JSON.parse(e.data) : e.data;
        if (data?.type === "ultron:oauth-success") {
          fetchIntegrations();
        }
      } catch { /* ignore non-JSON messages */ }
    }
    window.addEventListener("message", handleOAuthMessage);

    return () => {
      subscription.unsubscribe();
      window.removeEventListener("message", handleOAuthMessage);
    };
  }, [fetchIntegrations]);

  function isConnected(provider: string): boolean {
    return connectedProviders.some((i) => i.provider === provider && i.status === "active");
  }

  async function handleConnect(provider: string, apiKey: string, metadata?: Record<string, unknown>) {
    // Get a fresh token for the save request
    const { data: { session } } = await supabase.auth.getSession();
    const token = session?.access_token || accessToken;
    if (!token) throw new Error("Not authenticated");

    // Save via server-side endpoint which encrypts the key
    const res = await fetch("/api/integrations/save", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ provider, api_key: apiKey, metadata }),
    });

    const data = await res.json();
    if (!data.ok) {
      throw new Error(data.error || "Failed to save integration");
    }

    // Immediately update local state so UI reflects "Connected" without refresh
    setConnectedProviders((prev) => {
      const existing = prev.find((p) => p.provider === provider);
      if (existing) {
        return prev.map((p) =>
          p.provider === provider ? { ...p, status: "active", metadata: metadata || null } : p
        );
      }
      return [...prev, { provider, status: "active", metadata: metadata || null }];
    });
  }

  async function handleDisconnect(provider: string) {
    const { data: { session } } = await supabase.auth.getSession();
    const token = session?.access_token || accessToken;
    if (!token) return;

    // Disconnect via server-side endpoint
    await fetch("/api/integrations/save", {
      method: "DELETE",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ provider }),
    });

    // Immediately update local state
    setConnectedProviders((prev) =>
      prev.map((p) =>
        p.provider === provider ? { ...p, status: "invalid" } : p
      )
    );
  }

  async function handleGoogleConnect(service?: string) {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token || accessToken;

      if (!token) {
        setShowGoogleError(true);
        setTimeout(() => setShowGoogleError(false), 5000);
        return;
      }

      const qs = service ? `?service=${service}` : "";
      const res = await fetch(`/api/google/auth${qs}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (data.url) {
        window.location.href = data.url;
      } else {
        console.error("Google auth error:", data.error);
        setShowGoogleError(true);
        setTimeout(() => setShowGoogleError(false), 5000);
      }
    } catch (err) {
      console.error("Google auth error:", err);
      setShowGoogleError(true);
      setTimeout(() => setShowGoogleError(false), 5000);
    }
  }

  async function handleOAuthConnect(provider: string) {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token || accessToken;
      if (!token) return;
      const res = await fetch(`/api/integrations/oauth?provider=${provider}&token=${token}`);
      if (res.redirected) {
        // Open in popup
        const w = 600, h = 700;
        const left = window.screenX + (window.innerWidth - w) / 2;
        const top = window.screenY + (window.innerHeight - h) / 2;
        window.open(res.url, `${provider}_oauth`, `width=${w},height=${h},left=${left},top=${top}`);
      }
    } catch (err) {
      console.error(`[Integrations] ${provider} OAuth error:`, err);
    }
  }

  // Category filtering
  const googleCategory = "Communication";
  const showGoogle = activeCategory === "All" || activeCategory === googleCategory;
  const filteredApiKey = apiKeyIntegrations.filter(
    (def) => activeCategory === "All" || def.category === activeCategory
  );
  const filteredOAuth = oauthIntegrations.filter(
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
        <div className="flex items-center gap-3 px-4 py-3 rounded-xl bg-[rgba(255,255,255,0.08)] border border-[rgba(255,255,255,0.12)]">
          <Check className="w-5 h-5 text-white flex-shrink-0" />
          <p className="text-sm font-medium text-white">Google service connected successfully.</p>
        </div>
      )}

      {showGoogleError && (
        <div className="flex items-center gap-3 px-4 py-3 rounded-xl bg-[#EF4444]">
          <AlertCircle className="w-5 h-5 text-white flex-shrink-0" />
          <p className="text-sm font-medium text-white">Google connection failed. Please try again.</p>
        </div>
      )}

      {/* Category filter pills */}
      <div className="flex items-center gap-2 flex-wrap">
        {categories.map((cat) => (
          <button
            key={cat}
            onClick={() => setActiveCategory(cat)}
            className={
              activeCategory === cat
                ? "px-4 py-2 rounded-full text-xs font-medium bg-[rgba(218,78,36,0.15)] text-[#DA4E24] border border-[rgba(218,78,36,0.3)]"
                : "px-4 py-2 rounded-full text-xs font-medium text-[rgba(255,255,255,0.4)] border border-[rgba(255,255,255,0.08)] hover:border-[rgba(255,255,255,0.15)] hover:text-white transition-all"
            }
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Unified integration cards grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Google services — incremental consent (each requests only its scopes) */}
        {showGoogle && (
          <IntegrationCard
            accessToken={accessToken}
            provider="gmail"
            name="Gmail"
            description="Send and read emails through your Google account"
            icon={<Mail className="w-5 h-5 text-white" />}
            connected={isConnected("gmail")}
            isOAuth={true}
            statusLabel={isConnected("gmail") && googleEmail ? googleEmail : undefined}
            onConnect={async () => {}}
            onDisconnect={async () => {
              await fetch("/api/google/disconnect", {
                method: "POST",
                headers: { "Content-Type": "application/json", ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}) },
                body: JSON.stringify({ service: "gmail" }),
              });
              setConnectedProviders((prev) => prev.filter((p) => p.provider !== "gmail"));
            }}
            onOAuthConnect={() => handleGoogleConnect("gmail")}
          />
        )}
        {showGoogle && (
          <IntegrationCard
            accessToken={accessToken}
            provider="google_calendar"
            name="Google Calendar"
            description="Manage events and check availability"
            icon={<Calendar className="w-5 h-5 text-white" />}
            connected={isConnected("google_calendar")}
            isOAuth={true}
            statusLabel={isConnected("google_calendar") && googleEmail ? googleEmail : undefined}
            onConnect={async () => {}}
            onDisconnect={async () => {
              await fetch("/api/google/disconnect", {
                method: "POST",
                headers: { "Content-Type": "application/json", ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}) },
                body: JSON.stringify({ service: "google_calendar" }),
              });
              setConnectedProviders((prev) => prev.filter((p) => p.provider !== "google_calendar"));
            }}
            onOAuthConnect={() => handleGoogleConnect("calendar")}
          />
        )}

        {/* API key integrations */}
        {filteredApiKey.map((def) => {
          const connected = isConnected(def.provider);
          return (
            <IntegrationCard
              key={def.provider}
              accessToken={accessToken}
              provider={def.provider}
              name={def.name}
              description={def.description}
              icon={def.icon}
              connected={connected}
              inputPlaceholder={def.inputPlaceholder}
              secondInputPlaceholder={def.secondInputPlaceholder}
              onConnect={(key, metadata) => handleConnect(def.provider, key, metadata)}
              onDisconnect={() => handleDisconnect(def.provider)}
            />
          );
        })}

        {/* OAuth integrations (Notion, etc.) */}
        {filteredOAuth.map((def) => {
          const connected = isConnected(def.provider);
          const meta = connectedProviders.find((p) => p.provider === def.provider)?.metadata;
          return (
            <IntegrationCard
              key={def.provider}
              accessToken={accessToken}
              provider={def.provider}
              name={def.name}
              description={def.description}
              icon={def.icon}
              connected={connected}
              isOAuth={true}
              statusLabel={connected && meta ? (meta as Record<string, string>).workspace_name || "Connected" : undefined}
              onConnect={async () => {}}
              onDisconnect={() => handleDisconnect(def.provider)}
              onOAuthConnect={() => handleOAuthConnect(def.provider)}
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
            onConnect={async () => {}}
            onDisconnect={async () => {}}
          />
        ))}
      </div>
    </div>
  );
}
