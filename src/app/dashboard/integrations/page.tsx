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
  Workflow,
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
];

// Placeholder "coming soon" integrations
const placeholderIntegrations: IntegrationDef[] = [
  {
    provider: "notion",
    name: "Notion",
    description: "Create and manage docs and databases in Notion",
    icon: <FileText className="w-5 h-5 text-white" />,
    category: "Storage",
  },
  {
    provider: "salesforce",
    name: "Salesforce",
    description: "Connect your Salesforce CRM for deal and contact sync",
    icon: <Users className="w-5 h-5 text-white" />,
    category: "CRM",
  },
  {
    provider: "stripe",
    name: "Stripe",
    description: "Track payments, invoices, and subscription data",
    icon: <CreditCard className="w-5 h-5 text-white" />,
    category: "Automation",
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
  const [googleConnected, setGoogleConnected] = useState(false);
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
        setGoogleConnected(data.google_connected || false);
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
    if (searchParams.get("google") === "connected") {
      setShowGoogleSuccess(true);
      setGoogleConnected(true); // Optimistic: set immediately from URL signal
      window.history.replaceState({}, "", "/dashboard/integrations");
      setTimeout(() => setShowGoogleSuccess(false), 5000);
    }
    if (searchParams.get("google") === "error") {
      setShowGoogleError(true);
      window.history.replaceState({}, "", "/dashboard/integrations");
      setTimeout(() => setShowGoogleError(false), 5000);
    }
  }, [searchParams]);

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

  async function handleGoogleConnect() {
    try {
      // Always get a fresh session token for the auth request
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token || accessToken;

      if (!token) {
        setShowGoogleError(true);
        setTimeout(() => setShowGoogleError(false), 5000);
        return;
      }

      const res = await fetch("/api/google/auth", {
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

  async function handleGoogleDisconnect() {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token || accessToken;

      await fetch("/api/google/disconnect", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      });
      setGoogleConnected(false);
      setGoogleEmail(null);
      // Remove gmail from local state
      setConnectedProviders((prev) =>
        prev.filter((p) => p.provider !== "gmail")
      );
    } catch (err) {
      console.error("Google disconnect error:", err);
    }
  }

  // Category filtering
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
        <div className="flex items-center gap-3 px-4 py-3 rounded-xl bg-[rgba(255,255,255,0.08)] border border-[rgba(255,255,255,0.12)]">
          <Check className="w-5 h-5 text-white flex-shrink-0" />
          <p className="text-sm font-medium text-white">Google Workspace connected successfully.</p>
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
        {/* Google Workspace card */}
        {showGoogle && (
          <IntegrationCard
            accessToken={accessToken}
            provider="google_workspace"
            name="Google Workspace"
            description="Gmail, Calendar, Drive, Docs, Sheets & Contacts in one connection"
            icon={
              <svg className="w-5 h-5" viewBox="0 0 24 24">
                <path fill="white" fillOpacity="0.9" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" />
                <path fill="white" fillOpacity="0.7" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                <path fill="white" fillOpacity="0.5" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                <path fill="white" fillOpacity="0.6" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
              </svg>
            }
            connected={googleConnected}
            isOAuth={true}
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
