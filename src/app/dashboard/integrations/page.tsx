"use client";

import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/lib/supabase";
import { Integration } from "@/lib/supabase";
import IntegrationCard from "@/components/IntegrationCard";
import { Mail, Calendar, Users, Search, Shield } from "lucide-react";

type IntegrationDef = {
  provider: string;
  name: string;
  description: string;
  missingMessage: string;
  icon: React.ReactNode;
  isOAuth?: boolean;
};

const integrationDefs: IntegrationDef[] = [
  {
    provider: "google",
    name: "Google Gmail",
    description: "Let Ultron send emails on your behalf",
    missingMessage: "Without Gmail connected, Ultron can find leads but can't send outreach emails for you.",
    icon: <Mail className="w-5 h-5 text-[#DA4E24]" />,
    isOAuth: true,
  },
  {
    provider: "google_calendar",
    name: "Google Calendar",
    description: "Let Ultron schedule meetings",
    missingMessage: "Without Calendar connected, Ultron can't book meetings or check your availability.",
    icon: <Calendar className="w-5 h-5 text-[#0098F3]" />,
    isOAuth: true,
  },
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

export default function IntegrationsPage() {
  const [integrations, setIntegrations] = useState<Integration[]>([]);
  const [loading, setLoading] = useState(true);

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

  if (loading) {
    return (
      <div className="p-6 lg:p-8">
        <div className="animate-pulse space-y-4">
          <div className="h-8 bg-[rgba(255,255,255,0.04)] rounded w-40" />
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[...Array(5)].map((_, i) => <div key={i} className="h-40 bg-[rgba(255,255,255,0.04)] rounded-xl" />)}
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

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {integrationDefs.map((def) => {
          const connected = isConnected(def.provider);
          return (
            <div key={def.provider}>
              <IntegrationCard
                provider={def.provider}
                name={def.name}
                description={def.description}
                icon={def.icon}
                connected={connected}
                isOAuth={def.isOAuth}
                onConnect={(key) => handleConnect(def.provider, key)}
                onDisconnect={() => handleDisconnect(def.provider)}
                onOAuthConnect={def.isOAuth ? handleGoogleOAuth : undefined}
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
  );
}
