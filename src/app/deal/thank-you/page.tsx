"use client";

import { useEffect } from "react";
import Link from "next/link";
import { track } from "@/lib/analytics/track";
import { Events } from "@/lib/analytics/events";

export default function ThankYouPage() {
  useEffect(() => {
    track(Events.DEAL_THANK_YOU_VIEWED, {});
  }, []);

  return (
    <main className="min-h-screen bg-[#FAF9F6] text-[#1a1a1a]">
      <div className="mx-auto max-w-[640px] px-5 pt-32 pb-24 lg:px-0">
        <div className="mb-8 inline-flex h-14 w-14 items-center justify-center rounded-full bg-[#DA4E24]/10">
          <svg
            width="28"
            height="28"
            viewBox="0 0 24 24"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <path
              d="M5 12.5l4.5 4.5L19 7.5"
              stroke="#DA4E24"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </div>

        <h1 className="font-season text-[44px] font-[430] leading-[105%] tracking-[-0.02em] text-[#1a1a1a] sm:text-[52px]">
          You&apos;re in.
        </h1>

        <p className="mt-6 font-season text-[18px] leading-[1.55] text-[#1a1a1a]/70">
          Your SAFE agreement, pre-signed by the founder, is on its way to your
          inbox. Please countersign and return it whenever convenient.
        </p>

        <div className="mt-12 space-y-6 border-t border-[#1a1a1a]/10 pt-8 font-season text-[14px] leading-[1.6] text-[#1a1a1a]/65">
          <p>
            <span className="font-medium text-[#1a1a1a]">Card payments</span> —
            confirmed instantly. SAFE arrives within a few minutes.
          </p>
          <p>
            <span className="font-medium text-[#1a1a1a]">ACH, SEPA, or wire</span> —
            settlement takes 3–5 business days. We&apos;ll send your SAFE the moment
            funds clear.
          </p>
          <p>
            Questions? Reply to the confirmation email or reach the founders
            directly.
          </p>
        </div>

        <Link
          href="/deal"
          className="mt-12 inline-flex h-11 items-center rounded-full border border-[#1a1a1a]/15 px-6 font-season text-[13px] text-[#1a1a1a] transition-colors hover:border-[#1a1a1a]/30 hover:bg-[#1a1a1a]/[0.03]"
        >
          ← Back to the deal
        </Link>
      </div>
    </main>
  );
}
