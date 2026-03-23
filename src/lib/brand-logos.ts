// Brand name → logo URL mapping
// Uses local PNGs for known integrations, simple-icons CDN for everything else

const LOCAL_BRANDS: Record<string, string> = {
  hubspot: "/hubspot.png",
  gmail: "/gmail.png",
  apollo: "/apollo.png",
  notion: "/notion.png",
  airtable: "/airtable.png",
  clickup: "/clickup.png",
  calendly: "/calendly.png",
  n8n: "/n8n.png",
  apify: "/apify.png",
  brave: "/brave.png",
  instagram: "/instagram.png",
  telegram: "/telegram.png",
  "google maps": "/maps.png",
  "google meet": "/meet.png",
};

// simple-icons CDN slug overrides for names that don't match the default pattern
const SLUG_OVERRIDES: Record<string, string> = {
  "google sheets": "googlesheets",
  "google drive": "googledrive",
  "google cloud": "googlecloud",
  "google ads": "googleads",
  "google analytics": "googleanalytics",
  aws: "amazonaws",
  "amazon web services": "amazonaws",
  "vs code": "visualstudiocode",
  "visual studio code": "visualstudiocode",
  "power bi": "powerbi",
  "microsoft teams": "microsoftteams",
  "power automate": "powerautomate",
};

// Extended brand list: names that should be detected in text
// Each entry: [displayName, logoUrl]
const BRAND_ENTRIES: [string, string][] = [
  // Local integrations
  ...Object.entries(LOCAL_BRANDS).map(([name, url]) => [name, url] as [string, string]),
  // Additional common SaaS brands (via CDN)
  ...([
    "Stripe", "Shopify", "Zendesk", "Intercom", "Mailchimp", "Mixpanel",
    "Zoho", "GitHub", "Figma", "Dropbox", "Slack", "Trello",
    "Asana", "Jira", "Confluence", "Twilio", "SendGrid",
    "Zapier", "Webflow", "Supabase", "Vercel", "Netlify",
    "Docker", "Kubernetes", "MongoDB", "PostgreSQL", "Redis",
    "Snowflake", "Databricks", "Segment", "Amplitude",
    "Salesforce", "LinkedIn", "Twitter", "Facebook", "YouTube",
    "Google", "Microsoft", "Apple", "Amazon",
    "Freshdesk", "Pipedrive", "Monday.com", "Basecamp",
    "Loom", "Miro", "Canva", "Discord", "WhatsApp",
    "HubSpot", "Gmail", "Apollo", "Notion", "Airtable",
    "ClickUp", "Calendly", "n8n", "Apify", "Brave",
    "Instagram", "Telegram",
  ].map(name => {
    const lower = name.toLowerCase();
    // Skip if already in local brands
    if (LOCAL_BRANDS[lower]) return null;
    const slug = SLUG_OVERRIDES[lower] || lower.replace(/[^a-z0-9]/g, "");
    return [lower, `https://cdn.simpleicons.org/${slug}`] as [string, string];
  }).filter(Boolean) as [string, string][]),
];

// Build lookup map: lowercase name → logo URL
export const BRAND_MAP = new Map<string, string>(BRAND_ENTRIES);

// Sorted brand names by length (longest first) for greedy matching
export const BRAND_NAMES = Array.from(BRAND_MAP.keys()).sort((a, b) => b.length - a.length);

// Build regex pattern that matches any brand name (word boundary, case-insensitive)
// Use negative lookbehind/ahead to avoid matching partial words
const escaped = BRAND_NAMES.map(n => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
export const BRAND_REGEX = new RegExp(`\\b(${escaped.join("|")})\\b`, "gi");

export function getBrandLogo(name: string): string | null {
  return BRAND_MAP.get(name.toLowerCase()) || null;
}

/**
 * Preprocess a markdown string: inject inline <img> HTML before each brand name.
 * Returns a new markdown string with raw HTML image tags that rehype-raw will render.
 */
export function injectBrandLogos(markdown: string): string {
  BRAND_REGEX.lastIndex = 0;
  return markdown.replace(BRAND_REGEX, (match) => {
    const logo = BRAND_MAP.get(match.toLowerCase());
    if (!logo) return match;
    // Inline HTML img — rendered by rehype-raw
    return `<img src="${logo}" alt="" width="14" height="14" style="display:inline-block;vertical-align:middle;margin:-1px 2px 0 0;border-radius:2px;" onerror="this.style.display='none'" />${match}`;
  });
}
