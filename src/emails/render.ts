/**
 * Central registry for every Ultron email template.
 *
 * Each entry is:
 *   slug         — stable URL-safe id used in /preview/[slug] and test-send API
 *   category     — "transactional" | "marketing" (drives suppression logic)
 *   subject      — function producing the Subject header from props
 *   component    — React component rendered through @react-email/render
 *   sampleProps  — default props used by the preview route and test-send endpoint
 *   description  — short human label for ops dashboards
 *
 * Adding a new email:
 *   1. Create the .tsx component under transactional/ or marketing/
 *   2. Add the registry entry here
 *   3. It shows up automatically in /preview and the admin test-send panel
 */
import * as React from "react";
import { render as reactEmailRender } from "@react-email/render";

import Welcome, { WelcomeProps } from "./transactional/welcome";
import AgreementSent, {
  AgreementSentProps,
} from "./transactional/agreement-sent";
import AgreementSigned, {
  AgreementSignedProps,
} from "./transactional/agreement-signed";
import InvoicePaid, {
  InvoicePaidProps,
} from "./transactional/invoice-paid";
import ShareViewed, {
  ShareViewedProps,
} from "./transactional/share-viewed";
import ShareOtp, { ShareOtpProps } from "./transactional/share-otp";

import OnboardingDay0, {
  OnboardingDay0Props,
} from "./marketing/onboarding-day-0";
import OnboardingDay1, {
  OnboardingDay1Props,
} from "./marketing/onboarding-day-1";
import OnboardingDay3, {
  OnboardingDay3Props,
} from "./marketing/onboarding-day-3";
import OnboardingDay7, {
  OnboardingDay7Props,
} from "./marketing/onboarding-day-7";
import OnboardingDay14, {
  OnboardingDay14Props,
} from "./marketing/onboarding-day-14";
import WeeklyDigest, {
  WeeklyDigestProps,
} from "./marketing/weekly-digest";
import UpgradePrompt, {
  UpgradePromptProps,
} from "./marketing/upgrade-prompt";
import Milestone, { MilestoneProps } from "./marketing/milestone";
import Winback14, { Winback14Props } from "./marketing/winback-14";
import Winback30, { Winback30Props } from "./marketing/winback-30";
import Winback60, { Winback60Props } from "./marketing/winback-60";
import ChurnSave, { ChurnSaveProps } from "./marketing/churn-save";

export type EmailCategory = "transactional" | "marketing";

export interface EmailDefinition<P> {
  slug: string;
  category: EmailCategory;
  description: string;
  subject: (props: P) => string;
  component: React.ComponentType<P>;
  sampleProps: P;
}

/** Helper that narrows definition typing while keeping the registry iterable. */
function def<P extends object>(d: EmailDefinition<P>): EmailDefinition<P> {
  return d;
}

const FIRST_NAME = "Catalin";

export const emails = {
  // ── Transactional ───────────────────────────────────────────────────────
  welcome: def<WelcomeProps>({
    slug: "welcome",
    category: "transactional",
    description: "Signup confirmation",
    subject: () => "Welcome to Ultron",
    component: Welcome,
    sampleProps: { firstName: FIRST_NAME },
  }),
  "agreement-sent": def<AgreementSentProps>({
    slug: "agreement-sent",
    category: "transactional",
    description: "Agreement successfully dispatched",
    subject: (p) => `Agreement sent: ${p.agreementName}`,
    component: AgreementSent,
    sampleProps: {
      firstName: FIRST_NAME,
      agreementName: "Nexity Network Master Services Agreement",
      recipientEmail: "client@example.com",
      sentAt: new Date().toISOString(),
      viewUrl: "https://app.51ultron.com/dashboard/chat",
    },
  }),
  "agreement-signed": def<AgreementSignedProps>({
    slug: "agreement-signed",
    category: "transactional",
    description: "Agreement countersigned",
    subject: (p) => `Signed: ${p.agreementName}`,
    component: AgreementSigned,
    sampleProps: {
      firstName: FIRST_NAME,
      agreementName: "Nexity Network MSA",
      signerName: "Sarah Chen",
      signerEmail: "sarah@acme.com",
      amount: "$12,000",
      signedAt: new Date().toISOString(),
      viewUrl: "https://app.51ultron.com/dashboard/chat",
    },
  }),
  "invoice-paid": def<InvoicePaidProps>({
    slug: "invoice-paid",
    category: "transactional",
    description: "Stripe invoice paid",
    subject: (p) => `Paid: ${p.amount} from ${p.customerName}`,
    component: InvoicePaid,
    sampleProps: {
      firstName: FIRST_NAME,
      customerName: "Acme Corp",
      amount: "$4,800",
      invoiceNumber: "INV-2026-0042",
      paidAt: new Date().toISOString(),
      receiptUrl: "https://app.51ultron.com/dashboard/chat",
      dashboardUrl: "https://app.51ultron.com/dashboard/chat",
    },
  }),
  "share-viewed": def<ShareViewedProps>({
    slug: "share-viewed",
    category: "transactional",
    description: "Shared link opened",
    subject: (p) => `${p.viewer} opened ${p.linkName}`,
    component: ShareViewed,
    sampleProps: {
      firstName: FIRST_NAME,
      linkName: "Q2 pitch deck",
      resourceType: "document",
      viewer: "Sarah Chen",
      viewedAt: new Date().toISOString(),
      dashboardUrl: "https://app.51ultron.com/dashboard/chat",
    },
  }),
  "share-otp": def<ShareOtpProps>({
    slug: "share-otp",
    category: "transactional",
    description: "Email OTP for gated share",
    subject: (p) => `Your Ultron code: ${p.code}`,
    component: ShareOtp,
    sampleProps: {
      code: "384921",
      linkName: "Q2 pitch deck",
      expiresInMinutes: 10,
    },
  }),

  // ── Marketing / Lifecycle ───────────────────────────────────────────────
  "onboarding-day-0": def<OnboardingDay0Props>({
    slug: "onboarding-day-0",
    category: "marketing",
    description: "2h post-signup activation nudge",
    subject: () => "Ninety seconds from real output",
    component: OnboardingDay0,
    sampleProps: { firstName: FIRST_NAME },
  }),
  "onboarding-day-1": def<OnboardingDay1Props>({
    slug: "onboarding-day-1",
    category: "marketing",
    description: "Day 1: connect first integration",
    subject: () => "Plug Ultron into your stack today",
    component: OnboardingDay1,
    sampleProps: { firstName: FIRST_NAME },
  }),
  "onboarding-day-3": def<OnboardingDay3Props>({
    slug: "onboarding-day-3",
    category: "marketing",
    description: "Day 3: activate first automation",
    subject: () => "Switch Ultron on",
    component: OnboardingDay3,
    sampleProps: { firstName: FIRST_NAME },
  }),
  "onboarding-day-7": def<OnboardingDay7Props>({
    slug: "onboarding-day-7",
    category: "marketing",
    description: "Day 7: first week receipt",
    subject: () => "Week one: here is the receipt",
    component: OnboardingDay7,
    sampleProps: {
      firstName: FIRST_NAME,
      tasksCompleted: 37,
      emailsSent: 128,
      revenueTracked: "$8,400",
    },
  }),
  "onboarding-day-14": def<OnboardingDay14Props>({
    slug: "onboarding-day-14",
    category: "marketing",
    description: "Day 14: habit lock in, upgrade",
    subject: () => "Two weeks in. Time to decide.",
    component: OnboardingDay14,
    sampleProps: { firstName: FIRST_NAME },
  }),
  "weekly-digest": def<WeeklyDigestProps>({
    slug: "weekly-digest",
    category: "marketing",
    description: "Monday morning digest",
    subject: () => "Monday briefing from Ultron",
    component: WeeklyDigest,
    sampleProps: {
      firstName: FIRST_NAME,
      tasksCompleted: 22,
      emailsSent: 184,
      meetingsBooked: 6,
      revenueClosed: "$14,200",
      pendingApprovals: 3,
      topWin:
        "Closed a $9k contract with Acme Corp after Ultron sent the 3rd follow-up in your outbound sequence.",
    },
  }),
  "upgrade-prompt": def<UpgradePromptProps>({
    slug: "upgrade-prompt",
    category: "marketing",
    description: "Plan limit hit",
    subject: (p) => `You outgrew ${p.currentPlan}`,
    component: UpgradePrompt,
    sampleProps: {
      firstName: FIRST_NAME,
      limitReached: "monthly outbound volume",
      currentPlan: "Starter",
      suggestedPlan: "Operator",
      upgradeUrl: "https://app.51ultron.com/dashboard/chat",
    },
  }),
  milestone: def<MilestoneProps>({
    slug: "milestone",
    category: "marketing",
    description: "Celebrate a business milestone",
    subject: (p) => `You hit ${p.milestoneTitle}`,
    component: Milestone,
    sampleProps: {
      firstName: FIRST_NAME,
      milestoneTitle: "First 10 closed deals",
      milestoneDetail:
        "Ultron just logged your 10th closed deal. The pipeline is compounding, and the operator is getting sharper with every signal you feed it.",
    },
  }),
  "winback-14": def<Winback14Props>({
    slug: "winback-14",
    category: "marketing",
    description: "14d inactive winback",
    subject: () => "Your operator is ready when you are",
    component: Winback14,
    sampleProps: { firstName: FIRST_NAME },
  }),
  "winback-30": def<Winback30Props>({
    slug: "winback-30",
    category: "marketing",
    description: "30d inactive winback",
    subject: () => "Thirty days. Here is the cost.",
    component: Winback30,
    sampleProps: { firstName: FIRST_NAME },
  }),
  "winback-60": def<Winback60Props>({
    slug: "winback-60",
    category: "marketing",
    description: "60d last call winback",
    subject: () => "Last call for your Ultron workspace",
    component: Winback60,
    sampleProps: { firstName: FIRST_NAME },
  }),
  "churn-save": def<ChurnSaveProps>({
    slug: "churn-save",
    category: "marketing",
    description: "Post-cancel save with pause or downgrade",
    subject: () => "Before you close the door",
    component: ChurnSave,
    sampleProps: {
      firstName: FIRST_NAME,
      cancelledPlan: "Operator",
      accessUntil: new Date(
        Date.now() + 1000 * 60 * 60 * 24 * 12
      ).toISOString(),
      pauseUrl: "https://app.51ultron.com/dashboard/chat",
      downgradeUrl: "https://app.51ultron.com/dashboard/chat",
    },
  }),
} as const;

export type EmailSlug = keyof typeof emails;

export function isEmailSlug(x: string): x is EmailSlug {
  return x in emails;
}

export function listEmails(): Array<{
  slug: EmailSlug;
  category: EmailCategory;
  description: string;
}> {
  return (Object.keys(emails) as EmailSlug[]).map((slug) => ({
    slug,
    category: emails[slug].category,
    description: emails[slug].description,
  }));
}

/** Render a template by slug using its sample props (used by preview route). */
export async function renderBySlug(slug: EmailSlug): Promise<{
  subject: string;
  html: string;
  text: string;
  category: EmailCategory;
}> {
  // Registry entries are strongly typed per-slug; the cast here is internal
  // only and safe because sampleProps matches the template's declared props.
  const entry = emails[slug] as unknown as EmailDefinition<Record<string, unknown>>;
  const element = React.createElement(entry.component, entry.sampleProps);
  const [html, text] = await Promise.all([
    reactEmailRender(element),
    reactEmailRender(element, { plainText: true }),
  ]);
  return {
    subject: entry.subject(entry.sampleProps),
    html,
    text,
    category: entry.category,
  };
}

/**
 * Render a template by slug with caller-supplied props. Use this from
 * production code (webhooks, cron jobs, auth hooks) to deliver real emails.
 */
export async function renderTemplate<S extends EmailSlug>(
  slug: S,
  props: (typeof emails)[S]["sampleProps"]
): Promise<{
  subject: string;
  html: string;
  text: string;
  category: EmailCategory;
}> {
  const entry = emails[slug] as unknown as EmailDefinition<Record<string, unknown>>;
  const element = React.createElement(entry.component, props as Record<string, unknown>);
  const [html, text] = await Promise.all([
    reactEmailRender(element),
    reactEmailRender(element, { plainText: true }),
  ]);
  return {
    subject: entry.subject(props as Record<string, unknown>),
    html,
    text,
    category: entry.category,
  };
}
