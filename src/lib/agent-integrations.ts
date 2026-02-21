/**
 * Agent ↔ Integration mapping.
 *
 * Defines which integrations each agent archetype needs to run fully
 * autonomously, what fallback behaviour exists when an integration is
 * not connected, and the UI copy shown to nudge users to connect.
 */

export type IntegrationNeed = {
  provider: string;
  /** Human-readable name shown in the UI */
  label: string;
  /** Why this agent needs it */
  reason: string;
  /** What happens if not connected — "none" means feature is simply unavailable */
  fallback: "none" | "degraded" | "web_search";
  /** Description of the fallback behaviour */
  fallbackDescription: string;
  /** UI prompt shown on the Agents page when this integration is missing */
  connectPrompt: string;
};

export type ArchetypeIntegrations = {
  archetype: string;
  needs: IntegrationNeed[];
};

export const AGENT_INTEGRATIONS: ArchetypeIntegrations[] = [
  {
    archetype: "sentinel",
    needs: [
      {
        provider: "n8n",
        label: "n8n",
        reason: "Trigger automated workflows when infrastructure events are detected",
        fallback: "none",
        fallbackDescription: "Cannot trigger external automation workflows",
        connectPrompt: "Connect n8n to let Sentinel trigger automated workflows",
      },
    ],
  },
  {
    archetype: "cortex",
    needs: [
      {
        provider: "apify",
        label: "Apify",
        reason: "Deep web scraping for market research, competitor analysis, social profiles",
        fallback: "degraded",
        fallbackDescription: "Limited to publicly-available data via web search; no structured scraping",
        connectPrompt: "Connect Apify to unlock deep web scraping for research",
      },
    ],
  },
  {
    archetype: "specter",
    needs: [
      {
        provider: "apollo",
        label: "Apollo.io",
        reason: "Verified lead data — emails, titles, company info, intent signals",
        fallback: "web_search",
        fallbackDescription: "Falls back to web research for lead data; emails will be unverified and less accurate",
        connectPrompt: "Connect Apollo.io to unlock verified lead data and contact info",
      },
      {
        provider: "zerobounce",
        label: "ZeroBounce",
        reason: "Email verification before outreach to protect sender reputation",
        fallback: "none",
        fallbackDescription: "Emails sent without verification — higher bounce risk",
        connectPrompt: "Connect ZeroBounce to verify emails before outreach",
      },
      {
        provider: "apify",
        label: "Apify",
        reason: "Scrape LinkedIn, social profiles, and company pages for enrichment",
        fallback: "degraded",
        fallbackDescription: "Limited enrichment from publicly-available data only",
        connectPrompt: "Connect Apify to scrape social profiles for lead enrichment",
      },
    ],
  },
  {
    archetype: "striker",
    needs: [
      {
        provider: "hubspot",
        label: "HubSpot",
        reason: "Sync deals, contacts, and activities; read pipeline state",
        fallback: "none",
        fallbackDescription: "Deal tracking stays internal to Ultron only — no CRM sync",
        connectPrompt: "Connect HubSpot to sync deals and contacts to your CRM",
      },
    ],
  },
  {
    archetype: "pulse",
    needs: [
      {
        provider: "mailchimp",
        label: "Mailchimp",
        reason: "Create and send email campaigns, manage audiences",
        fallback: "none",
        fallbackDescription: "Cannot send email campaigns; content drafts only",
        connectPrompt: "Connect Mailchimp to send email campaigns directly",
      },
      {
        provider: "n8n",
        label: "n8n",
        reason: "Trigger content distribution workflows across platforms",
        fallback: "none",
        fallbackDescription: "Cannot trigger external distribution workflows",
        connectPrompt: "Connect n8n to automate content distribution",
      },
    ],
  },
];

/**
 * Google Workspace is needed by multiple agents.
 * This is handled separately because it uses OAuth, not API keys.
 */
export const GOOGLE_WORKSPACE_AGENTS: Record<string, string> = {
  specter: "Gmail (send outreach), Contacts (import leads)",
  striker: "Gmail (follow-ups), Calendar (meeting scheduling)",
  cortex: "Docs & Sheets (research reports), Drive (file storage)",
  pulse: "Gmail (newsletter drafts), Docs (content briefs)",
  sentinel: "Sheets (infrastructure logs)",
};

/** Look up the integration needs for a given archetype */
export function getIntegrationNeeds(archetype: string): IntegrationNeed[] {
  return AGENT_INTEGRATIONS.find((a) => a.archetype === archetype)?.needs || [];
}

/** Get all missing integrations for an archetype given the user's active providers */
export function getMissingIntegrations(
  archetype: string,
  activeProviders: string[]
): IntegrationNeed[] {
  const needs = getIntegrationNeeds(archetype);
  return needs.filter((n) => !activeProviders.includes(n.provider));
}
