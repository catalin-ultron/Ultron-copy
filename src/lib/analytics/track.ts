// ============================================================
// Client-side tracking helper.
//
// Use `track(Events.FOO, { ... })` — the props are type-checked
// against the event taxonomy in ./events.ts.
//
// Safe to call on the server (no-op). Safe to call before PostHog
// initialises (no-op). Never throws.
// ============================================================

import type { EventProps, EventName } from "./events";

export function track<K extends EventName>(name: K, props?: K extends keyof EventProps ? EventProps[K] : Record<string, unknown>): void {
  if (typeof window === "undefined") return;
  try {
    const ph = (window as unknown as { posthog?: { capture: (e: string, p?: Record<string, unknown>) => void } }).posthog;
    ph?.capture(name, (props as Record<string, unknown>) ?? {});
  } catch {
    // Analytics must never break the app.
  }
}

export function identify(userId: string, traits?: Record<string, unknown>): void {
  if (typeof window === "undefined") return;
  try {
    const ph = (window as unknown as { posthog?: { identify: (id: string, t?: Record<string, unknown>) => void } }).posthog;
    ph?.identify(userId, traits);
  } catch {
    // noop
  }
}

export function resetIdentity(): void {
  if (typeof window === "undefined") return;
  try {
    const ph = (window as unknown as { posthog?: { reset: () => void } }).posthog;
    ph?.reset();
  } catch {
    // noop
  }
}

/** Register properties that get attached to every subsequent event from this browser. */
export function setPersonProperties(props: Record<string, unknown>): void {
  if (typeof window === "undefined") return;
  try {
    const ph = (window as unknown as {
      posthog?: { setPersonProperties: (p: Record<string, unknown>) => void };
    }).posthog;
    ph?.setPersonProperties(props);
  } catch {
    // noop
  }
}
