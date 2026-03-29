import Stripe from "stripe";

let _stripe: Stripe | null = null;
export function getStripe(): Stripe {
  if (!_stripe) {
    _stripe = new Stripe(process.env.STRIPE_SECRET_KEY || "", {
      apiVersion: "2026-01-28.clover",
    });
  }
  return _stripe;
}

/** Create a Stripe instance from a user-provided API key (from integrations table) */
export function getStripeWithKey(apiKey: string): Stripe {
  return new Stripe(apiKey, {
    apiVersion: "2026-01-28.clover",
  });
}

// ─── Create or retrieve a Stripe customer for a deal contact ──────────────────

export async function getOrCreateCustomer(
  email: string,
  name?: string | null,
  metadata?: Record<string, string>,
): Promise<Stripe.Customer> {
  const stripe = getStripe();

  // Check if customer already exists
  const existing = await stripe.customers.list({ email, limit: 1 });
  if (existing.data.length > 0) return existing.data[0];

  return stripe.customers.create({
    email,
    name: name || undefined,
    metadata: metadata || {},
  });
}

// ─── Option A: Payment Links ──────────────────────────────────────────────────

export async function createPaymentLink(opts: {
  amount: number; // in dollars
  currency?: string;
  dealId: string;
  company: string;
  description?: string;
}): Promise<{ url: string; id: string }> {
  const stripe = getStripe();

  // Create a one-time price
  const price = await stripe.prices.create({
    unit_amount: Math.round(opts.amount * 100),
    currency: opts.currency || "usd",
    product_data: {
      name: opts.description || `Deal: ${opts.company}`,
      metadata: { deal_id: opts.dealId },
    },
  });

  const link = await stripe.paymentLinks.create({
    line_items: [{ price: price.id, quantity: 1 }],
    metadata: {
      deal_id: opts.dealId,
      source: "ultron_deals",
    },
    after_completion: {
      type: "redirect",
      redirect: { url: `${process.env.NEXT_PUBLIC_APP_URL || "https://app.51ultron.com"}/dashboard/deals?paid=${opts.dealId}` },
    },
  });

  return { url: link.url!, id: link.id };
}

// ─── Option B: Invoicing ──────────────────────────────────────────────────────

export async function createInvoice(opts: {
  customerId: string;
  dealId: string;
  items: Array<{ description: string; amount: number }>;
  daysUntilDue?: number;
  currency?: string;
}): Promise<Stripe.Invoice> {
  const stripe = getStripe();

  // Create invoice items
  for (const item of opts.items) {
    await stripe.invoiceItems.create({
      customer: opts.customerId,
      amount: Math.round(item.amount * 100),
      currency: opts.currency || "usd",
      description: item.description,
      metadata: { deal_id: opts.dealId },
    });
  }

  // Create and finalize the invoice
  const invoice = await stripe.invoices.create({
    customer: opts.customerId,
    collection_method: "send_invoice",
    days_until_due: opts.daysUntilDue || 30,
    metadata: {
      deal_id: opts.dealId,
      source: "ultron_deals",
    },
    auto_advance: true,
  });

  // Finalize so it can be sent
  const finalized = await stripe.invoices.finalizeInvoice(invoice.id);
  return finalized;
}

export async function sendInvoice(invoiceId: string): Promise<Stripe.Invoice> {
  const stripe = getStripe();
  return stripe.invoices.sendInvoice(invoiceId);
}

// ─── Option C: Subscriptions ──────────────────────────────────────────────────

export async function createSubscription(opts: {
  customerId: string;
  dealId: string;
  amount: number; // per interval in dollars
  interval: "month" | "year";
  currency?: string;
  productName?: string;
  trialDays?: number;
}): Promise<Stripe.Subscription> {
  const stripe = getStripe();

  // Create a recurring price
  const price = await stripe.prices.create({
    unit_amount: Math.round(opts.amount * 100),
    currency: opts.currency || "usd",
    recurring: { interval: opts.interval },
    product_data: {
      name: opts.productName || "Subscription",
      metadata: { deal_id: opts.dealId },
    },
  });

  return stripe.subscriptions.create({
    customer: opts.customerId,
    items: [{ price: price.id }],
    metadata: {
      deal_id: opts.dealId,
      source: "ultron_deals",
    },
    trial_period_days: opts.trialDays || undefined,
  });
}

export async function cancelSubscription(subscriptionId: string): Promise<Stripe.Subscription> {
  const stripe = getStripe();
  return stripe.subscriptions.cancel(subscriptionId);
}

// ─── Revenue Metrics ──────────────────────────────────────────────────────────

export type RevenueMetrics = {
  mrr: number;
  arr: number;
  totalCollected: number;
  outstanding: number;
  activeSubscriptions: number;
  pastDueSubscriptions: number;
  avgDealValue: number;
  recentPayments: Array<{
    amount: number;
    currency: string;
    status: string;
    date: string;
    description: string | null;
  }>;
};

export async function getRevenueMetrics(stripeOverride?: Stripe): Promise<RevenueMetrics> {
  const stripe = stripeOverride || getStripe();

  // Get active subscriptions for MRR (exclude scheduled cancellations)
  const activeSubs = await stripe.subscriptions.list({ status: "active", limit: 100 });
  const pastDueSubs = await stripe.subscriptions.list({ status: "past_due", limit: 100 });

  // Filter out subs that are active but scheduled to cancel at period end
  const trulyActiveSubs = activeSubs.data.filter(s => !s.cancel_at_period_end);

  let mrr = 0;
  for (const sub of trulyActiveSubs) {
    for (const item of sub.items.data) {
      const price = item.price;
      const amount = (price.unit_amount || 0) / 100;
      if (price.recurring?.interval === "year") {
        mrr += amount / 12;
      } else {
        mrr += amount;
      }
    }
  }

  // Get recent successful payments for total collected (last 30 days)
  const thirtyDaysAgo = Math.floor(Date.now() / 1000) - 30 * 86400;
  const charges = await stripe.charges.list({
    limit: 100,
    created: { gte: thirtyDaysAgo },
  });

  const totalCollected = charges.data
    .filter((c) => c.status === "succeeded")
    .reduce((sum, c) => sum + c.amount / 100, 0);

  // Get outstanding invoices
  const openInvoices = await stripe.invoices.list({ status: "open", limit: 100 });
  const outstanding = openInvoices.data.reduce(
    (sum, inv) => sum + (inv.amount_remaining || 0) / 100,
    0,
  );

  // Recent payments
  const recentPayments = charges.data.slice(0, 10).map((c) => ({
    amount: c.amount / 100,
    currency: c.currency,
    status: c.status || "unknown",
    date: new Date(c.created * 1000).toISOString().slice(0, 10),
    description: c.description || null,
  }));

  // Average deal value from successful charges
  const successfulCharges = charges.data.filter((c) => c.status === "succeeded");
  const avgDealValue =
    successfulCharges.length > 0
      ? successfulCharges.reduce((sum, c) => sum + c.amount / 100, 0) / successfulCharges.length
      : 0;

  return {
    mrr,
    arr: mrr * 12,
    totalCollected,
    outstanding,
    activeSubscriptions: trulyActiveSubs.length,
    pastDueSubscriptions: pastDueSubs.data.length,
    avgDealValue,
    recentPayments,
  };
}
