"use client";

// ============================================================
// PostHogProvider — mounts once at the root of the app.
//
// Responsibilities:
//   1. Initialise posthog-js with session recording + autocapture.
//   2. Fire pageview events on route changes (App Router doesn't do this automatically).
//   3. Apply per-path session recording rules (see SESSION_RECORDING_RULES).
//   4. Mask all form inputs by default + mask the Ultron chat UI.
//
// ENVIRONMENT VARIABLES
//   NEXT_PUBLIC_POSTHOG_KEY        — Project API key (phc_...). Required.
//   NEXT_PUBLIC_POSTHOG_HOST       — Optional override, defaults to https://eu.i.posthog.com
// ============================================================

import { useEffect, useRef } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import posthog from "posthog-js";

// ── Session recording policy per path prefix ──
// First match wins. `disabled: true` = do not record. Lower `sample_rate` =
// record that fraction of sessions. Absence of entry = default (below).
const SESSION_RECORDING_RULES: Array<{ match: (p: string) => boolean; sample_rate: number }> = [
  { match: (p) => p.startsWith("/deal"),       sample_rate: 1.0 },   // 100% — investor pages are high-value
  { match: (p) => p.startsWith("/enterprise"), sample_rate: 1.0 },
  { match: (p) => p === "/",                   sample_rate: 1.0 },
  { match: (p) => p.startsWith("/signup"),     sample_rate: 1.0 },
  { match: (p) => p.startsWith("/login"),      sample_rate: 1.0 },
  // Authenticated app: lower sample while we learn. Turn up to 1.0 during launch debug.
  { match: (p) => p.startsWith("/dashboard"),  sample_rate: 0.25 },
];
const DEFAULT_SAMPLE_RATE = 0.1;

function sampleRateForPath(pathname: string): number {
  for (const rule of SESSION_RECORDING_RULES) {
    if (rule.match(pathname)) return rule.sample_rate;
  }
  return DEFAULT_SAMPLE_RATE;
}

/**
 * Initialise posthog once on the client. Idempotent — re-renders won't re-init.
 */
function initPostHog(): boolean {
  if (typeof window === "undefined") return false;
  if ((window as unknown as { __posthog_initialised?: boolean }).__posthog_initialised) return true;

  const key = process.env.NEXT_PUBLIC_POSTHOG_KEY;
  if (!key) {
    // No key = silent no-op. Useful for dev builds without PostHog wired.
    return false;
  }
  const host = process.env.NEXT_PUBLIC_POSTHOG_HOST || "https://eu.i.posthog.com";

  posthog.init(key, {
    api_host: host,
    person_profiles: "identified_only",          // don't burn credits on anon bots; create profile on identify()
    capture_pageview: false,                     // we manage pageviews manually on route change
    capture_pageleave: true,
    autocapture: {
      dom_event_allowlist: ["click", "submit", "change"],
      // Don't autocapture textareas/inputs — we capture them server-side if needed.
      element_attribute_ignorelist: ["data-ph-no-capture"],
    },
    session_recording: {
      maskAllInputs: true,                       // mask by default, unmask with class="ph-no-mask"
      maskInputOptions: { password: true, email: false },
      maskTextSelector: ".ph-mask, [data-sensitive]",
      // The chat UI contains customer data — mask it unconditionally.
      blockSelector: ".ph-no-capture, [data-sensitive='hard']",
    },
    // `disable_session_recording: true` is set later per-path when rule says don't record.
    loaded: (ph) => {
      // Expose on window so the track() helper and legacy call sites can reach it.
      (window as unknown as Record<string, unknown>).posthog = ph;
    },
  });
  (window as unknown as { __posthog_initialised: boolean }).__posthog_initialised = true;
  return true;
}

export default function PostHogProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const lastPathRef = useRef<string | null>(null);

  // Init once on mount.
  useEffect(() => {
    initPostHog();
  }, []);

  // Manual pageview + per-path session recording decisions.
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!(window as unknown as { __posthog_initialised?: boolean }).__posthog_initialised) return;
    if (!pathname) return;

    const href = pathname + (searchParams?.toString() ? `?${searchParams.toString()}` : "");
    if (lastPathRef.current === href) return;
    lastPathRef.current = href;

    // Session recording policy: decide whether THIS session should keep recording.
    const rate = sampleRateForPath(pathname);
    try {
      if (rate <= 0) {
        posthog.stopSessionRecording?.();
      } else if (rate >= 1) {
        posthog.startSessionRecording?.();
      } else {
        // Probabilistic sample on session start (not every navigation).
        // If we already made the decision this session, respect it.
        const decisionKey = "__ph_sr_decision";
        const prior = sessionStorage.getItem(decisionKey);
        if (prior === null) {
          const keep = Math.random() < rate;
          sessionStorage.setItem(decisionKey, keep ? "1" : "0");
          if (keep) posthog.startSessionRecording?.();
          else posthog.stopSessionRecording?.();
        }
      }
    } catch {
      // noop — never block navigation on analytics
    }

    // Manual pageview.
    try {
      posthog.capture("$pageview", {
        $current_url: typeof window !== "undefined" ? window.location.href : undefined,
        path: pathname,
      });
    } catch {
      // noop
    }
  }, [pathname, searchParams]);

  return <>{children}</>;
}
