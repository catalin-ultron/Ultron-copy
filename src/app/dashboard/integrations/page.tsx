"use client";

import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/lib/supabase";
import { Integration } from "@/lib/supabase";
import IntegrationCard from "@/components/IntegrationCard";
import { Bot, Globe, Users, Shield, Search, Mail } from "lucide-react";

type IntegrationDef = {
  provider: string;
  name: string;
  description: string;
  icon: React.ReactNode;
  required?: boolean;
  isOAuth?: boolean;
};

const integrationDefs: IntegrationDef[] = [
  {
    provider: "anthropic",
    name: "Claude API",
    description: "Power Ultron's AI brain with Anthropic Claude",
    icon: <Bot className="w-5 h-5 text-primary" />,
    required: true,
  },
  {
    provider: "openrouter",
    name: "OpenRouter",
    description: "Alternative AI provider with multiple model access",
    icon: <Globe className="w-5 h-5 text-secondary" />,
  },
  {
    provider: "apollo",
    name: "Apollo.io",
    description: "Unlock verified lead data and contact info",
    icon: <Users className="w-5 h-5 text-warning" />,
  },
  {
    provider: "google",
    name: "Google Workspace",
    description: "Send emails, schedule calls, create docs",
    icon: <Mail className="w-5 h-5 text-danger" />,
    isOAuth: true,
  },
  {
    provider: "apify",
    name: "Apify",
    description: "Deep social media scraping and web automation",
    icon: <Search className="w-5 h-5 text-success" />,
  },
  {
    provider: "zerobounce",
    name: "ZeroBounce",
    description: "Email verification and deliverability",
    icon: <Shield className="w-5 h-5 text-primary-hover" />,
  },
];

export default function IntegrationsPage() {
  const [integrations, setIntegrations] = useState<Integration[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchIntegrations = useCallback(async () => {
    const { data } = await supabase
      .from("integrations")
      .select("*");

    if (data) setIntegrations(data);
    setLoading(false);
  }, []);

  useEffect(() => {
    fetchIntegrations();
  }, [fetchIntegrations]);

  function isConnected(provider: string): boolean {
    return integrations.some(
      (i) => i.provider === provider && i.status === "active"
    );
  }

  async function handleConnect(provider: string, apiKey: string) {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return;

    const existing = integrations.find((i) => i.provider === provider);

    if (existing) {
      await supabase
        .from("integrations")
        .update({
          api_key_encrypted: apiKey,
          status: "active",
          updated_at: new Date().toISOString(),
        })
        .eq("id", existing.id);
    } else {
      await supabase.from("integrations").insert({
        user_id: session.user.id,
        provider,
        api_key_encrypted: apiKey,
        status: "active",
      });
    }

    fetchIntegrations();
  }

  async function handleDisconnect(provider: string) {
    const integration = integrations.find((i) => i.provider === provider);
    if (!integration) return;

    await supabase
      .from("integrations")
      .update({ status: "invalid", api_key_encrypted: null })
      .eq("id", integration.id);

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

  if (loading) {
    return (
      <div className="p-6 lg:p-8">
        <div className="animate-pulse space-y-4">
          <div className="h-8 bg-surface rounded w-40" />
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {[...Array(6)].map((_, i) => (
              <div key={i} className="h-40 bg-surface rounded-xl" />
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 lg:p-8 space-y-6">
      <div>
        <h1 className="text-2xl font-heading font-bold text-text-primary">Integrations</h1>
        <p className="text-text-secondary text-sm mt-1">
          Connect your API keys and services to power Ultron
        </p>
      </div>

      <div className="glass-card rounded-xl p-4 border-primary/20 bg-primary/5">
        <div className="flex items-start gap-3">
          <Bot className="w-5 h-5 text-primary flex-shrink-0 mt-0.5" />
          <div>
            <p className="text-sm text-text-primary font-medium">
              Bring Your Own Key (BYOK)
            </p>
            <p className="text-xs text-text-secondary mt-0.5">
              Ultron uses your API keys to make calls. Your keys are stored securely and never used for anything else. Connect a Claude API or OpenRouter key to get started.
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {integrationDefs.map((def) => (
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
