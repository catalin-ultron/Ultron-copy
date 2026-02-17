"use client";

import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/lib/supabase";
import { Integration } from "@/lib/supabase";
import IntegrationCard from "@/components/IntegrationCard";
import { cn } from "@/lib/utils";
import { Bot, Globe, Users, Shield, Search, Mail } from "lucide-react";

type IntegrationDef = {
  provider: string;
  name: string;
  description: string;
  icon: React.ReactNode;
  required?: boolean;
  isOAuth?: boolean;
  category: string;
};

const integrationDefs: IntegrationDef[] = [
  { provider: "anthropic", name: "Claude API", description: "Power Ultron's AI brain with Anthropic Claude", icon: <Bot className="w-5 h-5 text-primary" />, required: true, category: "AI Tools" },
  { provider: "openrouter", name: "OpenRouter", description: "Alternative AI provider with multiple model access", icon: <Globe className="w-5 h-5 text-secondary" />, category: "AI Tools" },
  { provider: "apollo", name: "Apollo.io", description: "Unlock verified lead data and contact info", icon: <Users className="w-5 h-5 text-warning" />, category: "CRM" },
  { provider: "google", name: "Google Workspace", description: "Send emails, schedule calls, create docs", icon: <Mail className="w-5 h-5 text-danger" />, isOAuth: true, category: "Communication" },
  { provider: "apify", name: "Apify", description: "Deep social media scraping and web automation", icon: <Search className="w-5 h-5 text-success" />, category: "Automation" },
  { provider: "zerobounce", name: "ZeroBounce", description: "Email verification and deliverability", icon: <Shield className="w-5 h-5 text-secondary" />, category: "Communication" },
];

const categories = ["All", "AI Tools", "Communication", "CRM", "Automation"];

export default function IntegrationsPage() {
  const [integrations, setIntegrations] = useState<Integration[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeFilter, setActiveFilter] = useState("All");

  const fetchIntegrations = useCallback(async () => {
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

  function handleGoogleOAuth() {
    supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: `${window.location.origin}/api/google/callback`,
        scopes: "https://www.googleapis.com/auth/gmail.send https://www.googleapis.com/auth/calendar https://www.googleapis.com/auth/drive https://www.googleapis.com/auth/spreadsheets https://www.googleapis.com/auth/documents",
      },
    });
  }

  const filtered = activeFilter === "All"
    ? integrationDefs
    : integrationDefs.filter((d) => d.category === activeFilter);

  if (loading) {
    return (
      <div className="p-6 lg:p-8">
        <div className="animate-pulse space-y-4">
          <div className="h-8 bg-surface rounded w-40" />
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[...Array(6)].map((_, i) => <div key={i} className="h-40 bg-surface rounded-xl" />)}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 lg:p-8 space-y-6">
      <div>
        <h1 className="text-2xl font-heading font-bold text-text-primary">Available Integrations</h1>
        <p className="text-text-secondary text-sm mt-1">Connect your services to power Ultron</p>
      </div>

      {/* Filter pills */}
      <div className="flex items-center gap-2 flex-wrap">
        {categories.map((cat) => (
          <button
            key={cat}
            onClick={() => setActiveFilter(cat)}
            className={cn(activeFilter === cat ? "pill-active" : "pill")}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filtered.map((def) => (
          <IntegrationCard
            key={def.provider}
            provider={def.provider}
            name={def.name}
            description={def.description}
            icon={def.icon}
            connected={isConnected(def.provider)}
            required={def.required}
            isOAuth={def.isOAuth}
            onConnect={(key) => handleConnect(def.provider, key)}
            onDisconnect={() => handleDisconnect(def.provider)}
            onOAuthConnect={def.isOAuth ? handleGoogleOAuth : undefined}
          />
        ))}
      </div>
    </div>
  );
}
