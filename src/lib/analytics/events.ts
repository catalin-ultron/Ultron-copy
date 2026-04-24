// ============================================================
// Event taxonomy — single source of truth.
//
// How to add a new event:
//   1. Add a constant to `Events`.
//   2. Add a prop shape to `EventProps` so `track()` / `trackServer()` stay typed.
//
// How to add a new feature with 10 sub-actions:
//   DON'T add 10 event names. Use `FEATURE_USED` with { feature, action }.
//   This keeps dashboards parameterised and the taxonomy short.
// ============================================================

export const Events = {
  // ── Marketing / acquisition ────────────────────────────────
  PAGE_VIEWED: "$pageview",                 // Emitted by posthog-js autocapture; listed here for reference.
  SECTION_VIEWED: "section_viewed",         // IntersectionObserver-fired, one per (section,page) per session.
  CTA_CLICKED: "cta_clicked",               // Any <TrackedLink> / <TrackedButton>.

  // ── /deal (investor) funnel ────────────────────────────────
  DEAL_DECK_CLICKED: "deal_deck_clicked",
  DEAL_CALENDLY_CLICKED: "deal_calendly_clicked",
  DEAL_TRY_ULTRON_CLICKED: "deal_try_ultron_clicked",
  DEAL_TERMS_OPENED: "deal_terms_opened",
  DEAL_TERMS_CLOSED: "deal_terms_closed",
  DEAL_TIER_SELECTED: "deal_tier_selected",
  DEAL_CUSTOM_AMOUNT_ENTERED: "deal_custom_amount_entered",
  DEAL_INVEST_CLICKED: "deal_invest_clicked",
  DEAL_CHECKOUT_OPENED: "deal_checkout_opened",          // Stripe redirect opened in new tab.
  DEAL_CHECKOUT_STARTED: "deal_checkout_started",        // Server-side, Stripe session created.
  DEAL_INVESTMENT_COMPLETED: "deal_investment_completed",// Server-side, webhook-confirmed.
  DEAL_THANK_YOU_VIEWED: "deal_thank_you_viewed",

  // ── Auth ────────────────────────────────────────────────────
  SIGNUP_STARTED: "signup_started",
  SIGNUP_SUBMITTED: "signup_submitted",       // Client-side, when submit is clicked.
  SIGNUP_COMPLETED: "signup_completed",       // Server-side, after Supabase confirms.
  LOGIN_SUBMITTED: "login_submitted",
  LOGIN_COMPLETED: "login_completed",
  LOGOUT: "logout",

  // ── Activation (the only thing that matters for an AI product) ──
  FIRST_CHAT_SENT: "first_chat_sent",              // Server-side, once per user, on their very first message.
  FIRST_TOOL_CALL: "first_tool_call",              // Server-side, once per user, on first successful tool run.
  FIRST_ARTIFACT_CREATED: "first_artifact_created",// Server-side, once per user, on first canvas/carousel/doc saved.
  INTEGRATION_CONNECTED: "integration_connected",  // Every time, but dashboards can dedupe by (user, provider).

  // ── Monetisation / retention ───────────────────────────────
  CHECKOUT_STARTED: "checkout_started",           // Server-side, Stripe checkout session created.
  CREDITS_PURCHASED: "credits_purchased",         // Server-side, webhook-confirmed credit top-up.
  SUBSCRIPTION_UPGRADED: "subscription_upgraded", // Server-side, webhook-confirmed plan change to max.
  SUBSCRIPTION_CANCELLED: "subscription_cancelled",

  // ── Generic platform — DO NOT multiply per-feature event names ──
  FEATURE_USED: "feature_used",
} as const;

export type EventName = typeof Events[keyof typeof Events];

// ============================================================
// Prop shapes. Everything that appears in capture() must be listed
// so consumers are statically typed. Unknown events default to `Record<string, unknown>`.
// ============================================================

export type EventProps = {
  [Events.PAGE_VIEWED]: { $current_url?: string; [k: string]: unknown };
  [Events.SECTION_VIEWED]: { section: string; page: string; [k: string]: unknown };
  [Events.CTA_CLICKED]: {
    location: string;          // e.g. "hero", "navbar", "pricing_card_max", "deal_footer"
    label: string;             // human-readable button text
    destination?: string;      // href for links, or internal route for buttons
    page?: string;             // current page path
    [k: string]: unknown;
  };

  // Deal funnel
  [Events.DEAL_DECK_CLICKED]: { deck_url?: string };
  [Events.DEAL_CALENDLY_CLICKED]: { calendly_url?: string };
  [Events.DEAL_TRY_ULTRON_CLICKED]: Record<string, unknown>;
  [Events.DEAL_TERMS_OPENED]: Record<string, unknown>;
  [Events.DEAL_TERMS_CLOSED]: { seconds_open: number };
  [Events.DEAL_TIER_SELECTED]: { amount: number; is_custom: boolean };
  [Events.DEAL_CUSTOM_AMOUNT_ENTERED]: { amount: number };
  [Events.DEAL_INVEST_CLICKED]: { amount: number; is_custom: boolean };
  [Events.DEAL_CHECKOUT_OPENED]: { amount: number; session_id?: string };
  [Events.DEAL_CHECKOUT_STARTED]: { amount: number; session_id: string; commitment_id?: string };
  [Events.DEAL_INVESTMENT_COMPLETED]: { amount_usd: number; commitment_id?: string; stripe_session_id?: string };
  [Events.DEAL_THANK_YOU_VIEWED]: Record<string, unknown>;

  // Auth
  [Events.SIGNUP_STARTED]: { method?: "email" | "google" };
  [Events.SIGNUP_SUBMITTED]: { method: "email" | "google" };
  [Events.SIGNUP_COMPLETED]: { method: "email" | "google"; email?: string };
  [Events.LOGIN_SUBMITTED]: { method: "email" | "google" };
  [Events.LOGIN_COMPLETED]: { method: "email" | "google" };
  [Events.LOGOUT]: Record<string, unknown>;

  // Activation
  [Events.FIRST_CHAT_SENT]: { conversation_id?: string; message_length?: number; channel?: string };
  [Events.FIRST_TOOL_CALL]: { tool: string };
  [Events.FIRST_ARTIFACT_CREATED]: { kind: string; artifact_id?: string };
  [Events.INTEGRATION_CONNECTED]: { provider: string };

  // Monetisation
  [Events.CHECKOUT_STARTED]: { kind: "credits" | "subscription"; amount_usd?: number; session_id?: string };
  [Events.CREDITS_PURCHASED]: { amount_usd: number; new_balance?: number; stripe_session_id?: string };
  [Events.SUBSCRIPTION_UPGRADED]: { plan: string; stripe_session_id?: string };
  [Events.SUBSCRIPTION_CANCELLED]: { plan?: string };

  // Generic — intentionally loose. Populate `feature` + `action` and any extras.
  [Events.FEATURE_USED]: { feature: string; action: string; [k: string]: unknown };
};

// Helper for call sites that need the full union type.
export type AnyEvent = {
  [K in keyof EventProps]: { name: K; props: EventProps[K] };
}[keyof EventProps];
