"use client";

import React, { useState, useRef, useEffect } from "react";
import { track } from "@/lib/analytics/track";
import { Events } from "@/lib/analytics/events";

const COMMITTED = 387_000;
const TARGET = 1_500_000;
const PROGRESS = Math.min(100, (COMMITTED / TARGET) * 100);
const CALENDLY_URL = "https://calendly.com/catalinfetean/30min";
const INVESTMENT_DECK_URL = "https://www.nexitynetwork.org/company/deck/?tab=deck";

type Tier = { amount: number; label: string };
const TIERS: Tier[] = [
  { amount: 500, label: "$500" },
  { amount: 1_000, label: "$1K" },
  { amount: 5_000, label: "$5K" },
  { amount: 10_000, label: "$10K" },
  { amount: 25_000, label: "$25K" },
];

const fmtUSD = (n: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(n);

export default function DealClosing() {
  const [selectedTier, setSelectedTier] = useState<number>(10_000);
  const [customAmount, setCustomAmount] = useState("");
  const [dataRoomState, setDataRoomState] = useState<"idle" | "input" | "sent">("idle");
  const [termsOpen, setTermsOpen] = useState(false);
  const termsOpenedAtRef = useRef<number | null>(null);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [investorName, setInvestorName] = useState("");
  const [investorEmail, setInvestorEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [checkoutUrl, setCheckoutUrl] = useState<string | null>(null);
  const dataRoomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (dataRoomState !== "input") return;
    const onClick = (e: MouseEvent) => {
      if (dataRoomRef.current && !dataRoomRef.current.contains(e.target as Node)) {
        setDataRoomState("idle");
      }
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, [dataRoomState]);

  const effectiveAmount = customAmount ? Number(customAmount) : selectedTier;

  const handleCommit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    setCheckoutUrl(null);
    setSubmitting(true);

    try {
      const res = await fetch("/api/invest/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          full_name: investorName.trim(),
          email: investorEmail.trim(),
          tier: effectiveAmount,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Checkout failed");
      if (!data?.url) throw new Error("No checkout URL returned");

      setCheckoutUrl(data.url);
      track(Events.DEAL_CHECKOUT_OPENED, { amount: effectiveAmount, session_id: data.session_id });
      window.location.href = data.url;
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Something went wrong. Try again.";
      console.error("[commit error]", err);
      setCheckoutUrl(null);
      setSubmitError(message);
      setSubmitting(false);
    }
  };

  return (
    <section id="commit" className="relative bg-[#0a0a0a]">
      <div className="mx-auto max-w-[960px] px-5 pt-24 lg:px-0">
        {/* ── Section title ── */}
        <span className="font-season text-[12px] uppercase tracking-[0.15em] text-white/60">
          Invest
        </span>
        <h2 className="mt-4 font-season text-[36px] font-[430] leading-[105%] tracking-[-0.02em] text-white sm:text-[44px] lg:text-[52px]">
          $7M pre-money seed round
          <br className="hidden sm:block" />
          {" "}with standard SAFE.
        </h2>

        {/* ── Progress bar ── */}
        <div className="mt-12">
          <div className="flex items-baseline justify-between">
            <p className="font-season text-[14px] text-white tracking-[-0.01em]">
              {fmtUSD(COMMITTED)} committed
            </p>
            <p className="font-season text-[14px] text-white/40 tracking-[-0.01em]">
              {fmtUSD(TARGET)} target
            </p>
          </div>
          <div className="mt-3 h-[3px] w-full overflow-hidden rounded-full bg-white/[0.08]">
            <div
              className="h-full rounded-full bg-white transition-all duration-1000"
              style={{ width: `${PROGRESS}%` }}
            />
          </div>
          <p className="mt-3 font-season text-[12px] text-white/35">
            Pre-seed round · SAFE · $7M pre-money · Closes when full
          </p>
        </div>

        {/* ── Two-column layout ── */}
        <div className="mt-16 grid gap-6 lg:grid-cols-[1fr_1.2fr] lg:gap-8 pb-24">
          {/* LEFT — two action cards */}
          <div className="flex flex-col gap-6">
            <div className="rounded-2xl border border-white/[0.08] bg-white/[0.025] p-6 sm:p-7">
              <h3 className="font-season text-[20px] font-[430] text-white tracking-[-0.01em]">
                Talk first
              </h3>
              <p className="mt-2 font-season text-[14px] leading-[1.6] text-white/55">
                20 minutes with the founders. No deck required.
              </p>
              <a
                href={CALENDLY_URL}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => track(Events.DEAL_CALENDLY_CLICKED, { calendly_url: CALENDLY_URL })}
                className="mt-5 inline-flex h-10 items-center rounded-full border border-white/[0.15] px-5 font-season text-[13px] text-white transition-colors hover:border-white/30 hover:bg-white/[0.04]"
              >
                Schedule a call
              </a>
            </div>

            <div ref={dataRoomRef} className="rounded-2xl border border-white/[0.08] bg-white/[0.025] p-6 sm:p-7">
              <h3 className="font-season text-[20px] font-[430] text-white tracking-[-0.01em]">
                Investor Relations
              </h3>
              <p className="mt-2 font-season text-[14px] leading-[1.6] text-white/55">
                Company financials and data room.
              </p>
              <a
                href={INVESTMENT_DECK_URL}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => track(Events.DEAL_DECK_CLICKED, { deck_url: INVESTMENT_DECK_URL })}
                className="mt-5 inline-flex h-10 items-center rounded-full border border-white/[0.15] px-5 font-season text-[13px] text-white transition-colors hover:border-white/30 hover:bg-white/[0.04]"
              >
                Investment deck
              </a>
            </div>
          </div>

          {/* RIGHT — investment checkout */}
          <div className="rounded-2xl border border-white/[0.08] bg-white/[0.025] p-6 sm:p-8">
            <h3 className="font-season text-[24px] font-[430] text-white tracking-[-0.02em]">
              Commit to this round
            </h3>

            <div className="mt-6 flex flex-wrap gap-2">
              {TIERS.map((tier) => {
                const active = selectedTier === tier.amount && !customAmount;
                return (
                  <button
                    key={tier.amount}
                    type="button"
                    onClick={() => {
                      setSelectedTier(tier.amount);
                      setCustomAmount("");
                      track(Events.DEAL_TIER_SELECTED, { amount: tier.amount, is_custom: false });
                    }}
                    className={`h-10 rounded-full border px-5 font-season text-[13px] transition-all ${
                      active
                        ? "border-white bg-white text-black"
                        : "border-white/[0.15] text-white/80 hover:border-white/30"
                    }`}
                  >
                    {tier.label}
                  </button>
                );
              })}
            </div>

            <div className="mt-4 flex items-center rounded-full border border-white/[0.12] transition-colors focus-within:border-white/25">
              <span className="pl-5 font-season text-[14px] text-white/50">$</span>
              <input
                type="number"
                inputMode="numeric"
                min={0}
                placeholder="Or enter a custom amount"
                value={customAmount}
                onChange={(e) => setCustomAmount(e.target.value)}
                onBlur={() => {
                  const n = Number(customAmount);
                  if (n > 0) track(Events.DEAL_CUSTOM_AMOUNT_ENTERED, { amount: n });
                }}
                className="h-11 w-full rounded-full bg-transparent px-3 font-season text-[14px] text-white placeholder:text-white/35 outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
              />
            </div>

            <p className="mt-4 font-season text-[13px] text-white/50">
              SAFE · $7M pre-money cap · No discount · Card, ACH, SEPA, wire, Apple/Google Pay
            </p>

            {/* CTA row */}
            <div className="mt-6 flex gap-3 items-stretch">
              <button
                type="button"
                onClick={() => {
                  track(Events.DEAL_INVEST_CLICKED, {
                    amount: effectiveAmount,
                    is_custom: !!customAmount,
                  });
                  setCheckoutOpen(true);
                }}
                disabled={effectiveAmount < 500}
                className="flex-1 h-12 rounded-full bg-white font-season text-[15px] font-medium text-black transition-all hover:bg-white/90 disabled:cursor-not-allowed disabled:bg-white/10 disabled:text-white/30"
              >
                Invest {fmtUSD(effectiveAmount || 0)}
              </button>
              <button
                type="button"
                onClick={() => {
                  termsOpenedAtRef.current = Date.now();
                  track(Events.DEAL_TERMS_OPENED, {});
                  setTermsOpen(true);
                }}
                className="h-12 rounded-full border border-white/[0.15] px-5 font-season text-[13px] text-white/80 transition-colors hover:border-white/30 hover:bg-white/[0.04]"
              >
                Review terms
              </button>
            </div>
            <p className="mt-3 font-season text-[12px] text-white/40">
              Minimum $500 · No obligation until SAFE is signed
            </p>
          </div>
        </div>
      </div>

      {/* ── Warm horizon glow ── */}
      <div
        className="h-[180px] w-full sm:h-[240px]"
        style={{
          background: "linear-gradient(to bottom, #0a0a0a 0%, rgba(10,10,10,0.97) 20%, rgba(60,30,15,0.4) 60%, rgba(195,100,60,0.25) 85%, rgba(218,119,86,0.35) 100%)",
        }}
      />

      {/* ── Checkout modal ── */}
      {checkoutOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-5 backdrop-blur-sm"
          onClick={() => !submitting && setCheckoutOpen(false)}
        >
          <form
            onSubmit={handleCommit}
            className="w-full max-w-md rounded-2xl border border-white/[0.08] bg-[#111] p-8"
            onClick={(e) => e.stopPropagation()}
          >
            <h4 className="font-season text-[22px] font-[430] text-white tracking-[-0.02em]">
              Commit {fmtUSD(effectiveAmount)}
            </h4>
            <p className="mt-2 font-season text-[13px] text-white/50">
              Enter your details. We&apos;ll send your pre-signed SAFE after payment.
            </p>

            <div className="mt-6 space-y-3">
              <input
                type="text"
                required
                autoFocus
                placeholder="Full legal name"
                value={investorName}
                onChange={(e) => setInvestorName(e.target.value)}
                disabled={submitting}
                className="h-11 w-full rounded-full border border-white/[0.12] bg-white/[0.03] px-5 font-season text-[14px] text-white placeholder:text-white/30 outline-none focus:border-white/25 disabled:opacity-50"
              />
              <input
                type="email"
                required
                placeholder="your@email.com"
                value={investorEmail}
                onChange={(e) => setInvestorEmail(e.target.value)}
                disabled={submitting}
                className="h-11 w-full rounded-full border border-white/[0.12] bg-white/[0.03] px-5 font-season text-[14px] text-white placeholder:text-white/30 outline-none focus:border-white/25 disabled:opacity-50"
              />
            </div>

            {submitError && (
              <p className="mt-4 font-season text-[12px] text-red-400">{submitError}</p>
            )}

            {checkoutUrl && (
              <div className="mt-4 rounded-2xl border border-white/[0.08] bg-white/[0.03] p-4">
                <p className="font-season text-[12px] leading-[1.5] text-white/60">
                  If Stripe didn&apos;t open automatically, use this fallback.
                </p>
                <a
                  href={checkoutUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-3 inline-flex h-10 w-full items-center justify-center rounded-full bg-white font-season text-[13px] font-medium text-black transition-colors hover:bg-white/90"
                >
                  Open Stripe checkout
                </a>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || !investorName.trim() || !investorEmail.trim()}
              className="mt-6 h-12 w-full rounded-full bg-white font-season text-[15px] font-medium text-black transition-colors hover:bg-white/90 disabled:cursor-not-allowed disabled:bg-white/10 disabled:text-white/30"
            >
              {submitting ? "Preparing payment…" : `Continue to payment`}
            </button>
            <button
              type="button"
              onClick={() => {
                setCheckoutOpen(false);
                setSubmitError(null);
                setCheckoutUrl(null);
              }}
              disabled={submitting}
              className="mt-3 h-10 w-full rounded-full font-season text-[12px] text-white/50 transition-colors hover:text-white/80"
            >
              Cancel
            </button>
            <p className="mt-4 font-season text-[11px] leading-[1.6] text-white/35">
              Payment processed via Stripe. SAFE pre-signed by founder, delivered by email.
              ACH/wire takes 3–5 days to clear.
            </p>
          </form>
        </div>
      )}

      {/* ── Terms modal ── */}
      {termsOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-5 backdrop-blur-sm"
          onClick={() => {
            const openedAt = termsOpenedAtRef.current;
            if (openedAt) {
              track(Events.DEAL_TERMS_CLOSED, { seconds_open: Math.round((Date.now() - openedAt) / 1000) });
              termsOpenedAtRef.current = null;
            }
            setTermsOpen(false);
          }}
        >
          <div
            className="w-full max-w-lg max-h-[85vh] overflow-y-auto scrollbar-none rounded-2xl border border-white/[0.08] bg-[#111] p-8"
            onClick={(e) => e.stopPropagation()}
          >
            <h4 className="font-season text-[22px] font-[430] text-white tracking-[-0.02em]">
              SAFE term sheet
            </h4>
            <p className="mt-2 font-season text-[13px] text-white/50">
              Summary of key terms for prospective investors
            </p>

            <div className="mt-8 space-y-0 font-season text-[14px] leading-[1.6]">
              <TermRow label="Instrument" value="Post-Money SAFE" />
              <TermRow label="Template" value="Standard YC SAFE (2024)" />
              <TermRow label="Pre-money valuation cap" value="$7,000,000" />
              <TermRow label="Discount rate" value="None" />
              <TermRow label="Round type" value="Pre-seed" />
              <TermRow label="Target raise" value="$1,500,000" />
              <TermRow label="Minimum check" value="$500" />
              <TermRow label="Closing" value="Rolling, closes when full" />

              <div className="pt-6 pb-2">
                <p className="font-season text-[11px] uppercase tracking-[0.15em] text-white/40">
                  Conversion & governance
                </p>
              </div>

              <TermRow label="Conversion trigger" value="Next priced equity round (Qualified Financing)" />
              <TermRow label="Conversion price" value="Lower of: (a) cap-derived price, or (b) round price" />
              <TermRow label="Pro-rata rights" value="Yes, investors may participate in future rounds" />
              <TermRow label="MFN provision" value="Yes, if better SAFE terms issued before conversion, investors get the better terms" />
              <TermRow label="Information rights" value="Annual financial summary and material updates" />
              <TermRow label="Board seats" value="None, founders retain full board control" />

              <div className="pt-6 pb-2">
                <p className="font-season text-[11px] uppercase tracking-[0.15em] text-white/40">
                  Dissolution & exit
                </p>
              </div>

              <TermRow label="Dissolution / wind-down" value="Purchase amount returned before any distribution to common holders" />
              <TermRow label="Liquidity event" value="Converts to common stock at cap-derived price, or purchase amount returned, whichever is greater" />
              <TermRow label="Governing law" value="State of Delaware, USA" />
            </div>

            <p className="mt-8 font-season text-[12px] text-white/40 leading-[1.6]">
              This is a summary of anticipated terms and does not constitute a legal offer.
              Final terms will be set forth in the executed SAFE agreement.
              No obligation until SAFE is signed by both parties.
            </p>
            <button
              type="button"
              onClick={() => {
            const openedAt = termsOpenedAtRef.current;
            if (openedAt) {
              track(Events.DEAL_TERMS_CLOSED, { seconds_open: Math.round((Date.now() - openedAt) / 1000) });
              termsOpenedAtRef.current = null;
            }
            setTermsOpen(false);
          }}
              className="mt-6 h-10 w-full rounded-full border border-white/[0.12] font-season text-[13px] text-white transition-colors hover:border-white/25 hover:bg-white/[0.04]"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

function TermRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-6 border-b border-white/[0.06] py-3.5">
      <span className="shrink-0 font-season text-[13px] text-white/60">{label}</span>
      <span className="text-right font-season text-[13px] text-white">{value}</span>
    </div>
  );
}
