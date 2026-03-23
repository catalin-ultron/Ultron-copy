// Brand name → logo URL mapping
// Uses simple-icons npm package (3,400+ icons) for SVG data URIs,
// local PNGs for custom integrations, CDN fallback for anything else.

// ── Local PNGs for integrations without simple-icons entries ─────────────────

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

// ── simple-icons: name → export key mapping ─────────────────────────────────
// The npm package exports icons as siPascalCase (e.g. siZapier, siGithub)
// For names that don't follow the pattern, we map manually.

const SI_KEY_OVERRIDES: Record<string, string> = {
  "google sheets": "siGooglesheets",
  "google drive": "siGoogledrive",
  "google cloud": "siGooglecloud",
  "google ads": "siGoogleads",
  "google analytics": "siGoogleanalytics",
  aws: "siAmazonwebservices",
  "amazon web services": "siAmazonwebservices",
  "vs code": "siVisualstudiocode",
  "visual studio code": "siVisualstudiocode",
  "power bi": "siPowerbi",
  "microsoft teams": "siMicrosoftteams",
  "power automate": "siPowerautomate",
  "monday.com": "siMondaydotcom",
  github: "siGithub",
  linkedin: "siLinkedin",
  youtube: "siYoutube",
  whatsapp: "siWhatsapp",
  postgresql: "siPostgresql",
  sendgrid: "siSendgrid",
};

// CDN slug overrides for brands not in the npm package
const CDN_SLUG_OVERRIDES: Record<string, string> = {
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

// ── Build SVG data URI from simple-icons ────────────────────────────────────

let simpleIcons: Record<string, { svg: string; hex: string; path: string; title: string; slug: string }> | null = null;

function getSimpleIcons() {
  if (!simpleIcons) {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      simpleIcons = require("simple-icons") as typeof simpleIcons;
    } catch {
      simpleIcons = {};
    }
  }
  return simpleIcons!;
}

function makeSvgDataUri(svg: string, hex: string): string {
  // Inject fill color into the SVG
  const colored = svg.replace("<svg ", `<svg fill="#${hex}" `);
  return `data:image/svg+xml,${encodeURIComponent(colored)}`;
}

function getSimpleIconUrl(name: string): string | null {
  const icons = getSimpleIcons();
  const lower = name.toLowerCase();

  // Try explicit override first
  const overrideKey = SI_KEY_OVERRIDES[lower];
  if (overrideKey && icons[overrideKey]) {
    const icon = icons[overrideKey];
    return makeSvgDataUri(icon.svg, icon.hex);
  }

  // Try standard siPascalCase key
  const pascalKey = "si" + lower.charAt(0).toUpperCase() + lower.slice(1).replace(/[^a-zA-Z0-9]/g, "");
  // Also try exact case match from Object.keys
  const exactKey = Object.keys(icons).find(k => k.toLowerCase() === pascalKey.toLowerCase());
  if (exactKey && icons[exactKey]) {
    const icon = icons[exactKey];
    return makeSvgDataUri(icon.svg, icon.hex);
  }

  // Try finding by slug
  const targetSlug = lower.replace(/[^a-z0-9]/g, "");
  const bySlug = Object.values(icons).find(i => i?.slug === targetSlug);
  if (bySlug) {
    return makeSvgDataUri(bySlug.svg, bySlug.hex);
  }

  return null;
}

// ── Brand list ──────────────────────────────────────────────────────────────

const BRAND_NAMES_LIST = [
  // These are all the brand names we detect in text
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
  "Instagram", "Telegram", "Gumloop",
];

// ── Build lookup map ────────────────────────────────────────────────────────

function buildBrandMap(): Map<string, string> {
  const entries: [string, string][] = [];

  // 1. Local PNGs first (highest priority)
  for (const [name, url] of Object.entries(LOCAL_BRANDS)) {
    entries.push([name, url]);
  }

  // 2. For each brand name, try simple-icons npm package, then CDN fallback
  for (const name of BRAND_NAMES_LIST) {
    const lower = name.toLowerCase();
    if (LOCAL_BRANDS[lower]) continue; // Already covered by local PNGs

    // Try simple-icons npm package first
    const siUrl = getSimpleIconUrl(lower);
    if (siUrl) {
      entries.push([lower, siUrl]);
      continue;
    }

    // Fallback to CDN
    const slug = CDN_SLUG_OVERRIDES[lower] || lower.replace(/[^a-z0-9]/g, "");
    entries.push([lower, `https://cdn.simpleicons.org/${slug}`]);
  }

  return new Map(entries);
}

export const BRAND_MAP = buildBrandMap();

// Sorted brand names by length (longest first) for greedy matching
export const BRAND_NAMES = Array.from(BRAND_MAP.keys()).sort((a, b) => b.length - a.length);

// Build regex pattern that matches any brand name (word boundary, case-insensitive)
const escaped = BRAND_NAMES.map(n => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
export const BRAND_REGEX = new RegExp(`\\b(${escaped.join("|")})\\b`, "gi");

export function getBrandLogo(name: string): string | null {
  return BRAND_MAP.get(name.toLowerCase()) || null;
}
