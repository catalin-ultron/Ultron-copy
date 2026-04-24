// ============================================================
// Server-side tracking via posthog-node.
//
// Use `trackServer(userId, Events.FOO, { ... })` from any API route,
// webhook handler, or cron. This is the ONLY trustworthy source for
// revenue / lifecycle events — never trust the browser for those.
//
// Singleton, lazy-initialised. Silently no-ops if POSTHOG_KEY is unset.
// Never throws.
// ============================================================

import { PostHog } from "posthog-node";
import type { EventProps, EventName } from "./events";

let _client: PostHog | null = null;
let _initAttempted = false;

function getClient(): PostHog | null {
  if (_initAttempted) return _client;
  _initAttempted = true;

  const key = process.env.NEXT_PUBLIC_POSTHOG_KEY || process.env.POSTHOG_KEY;
  if (!key) return null;

  const host = process.env.POSTHOG_INGEST_HOST || process.env.NEXT_PUBLIC_POSTHOG_HOST || "https://eu.i.posthog.com";

  try {
    _client = new PostHog(key, {
      host,
      flushAt: 1,         // flush every event — API routes are short-lived
      flushInterval: 0,
    });
  } catch (err) {
    console.error("[analytics] posthog-node init failed:", err);
    _client = null;
  }
  return _client;
}

/**
 * Fire an event server-side. `userId` is the Supabase auth.users.id (UUID).
 * For anonymous events (e.g. pre-signup), pass the PostHog anon distinct_id
 * from the client (you'd have to plumb it through — usually not worth it).
 */
export async function trackServer<K extends EventName>(
  userId: string,
  name: K,
  props?: K extends keyof EventProps ? EventProps[K] : Record<string, unknown>,
): Promise<void> {
  const client = getClient();
  if (!client) return;
  try {
    client.capture({
      distinctId: userId,
      event: name,
      properties: (props as Record<string, unknown>) ?? {},
    });
    // `flushAt: 1` means capture already flushes, but awaiting shutdown
    // isn't needed — posthog-node batches in-memory and retries.
  } catch (err) {
    console.error(`[analytics] trackServer(${name}) failed:`, err);
  }
}

/**
 * Set person properties server-side. Use when Stripe webhook tells you
 * someone upgraded, so the user profile in PostHog reflects `plan = max`
 * immediately without waiting for the next client event.
 */
export async function setPersonPropertiesServer(userId: string, props: Record<string, unknown>): Promise<void> {
  const client = getClient();
  if (!client) return;
  try {
    client.capture({
      distinctId: userId,
      event: "$set",
      properties: { $set: props },
    });
  } catch (err) {
    console.error("[analytics] setPersonPropertiesServer failed:", err);
  }
}

/**
 * For Next.js serverless envs, call this at the end of a handler if you want
 * to guarantee the event is flushed before the Lambda freezes. Optional —
 * flushAt:1 usually works.
 */
export async function flushAnalytics(): Promise<void> {
  const client = getClient();
  if (!client) return;
  try {
    await client.flush();
  } catch {
    // noop
  }
}

// ============================================================
// First-time event helpers.
//
// These wrap trackServer() with "fire only the first time for this user"
// logic, backed by a boolean column on `profiles`. We use Supabase's UPDATE
// with a WHERE clause that only matches if the flag is still false — this
// is atomic, so two parallel requests can't both fire the first_chat event.
// ============================================================

import type { SupabaseClient } from "@supabase/supabase-js";

type FirstEventFlag =
  | "has_sent_first_chat"
  | "has_made_first_tool_call"
  | "has_created_first_artifact"
  | "has_completed_signup";

/**
 * Fires the event ONLY IF the boolean flag on `profiles` is currently false.
 * Atomic: uses a conditional UPDATE that only matches the row when the flag
 * is still false, so concurrent requests can't double-fire.
 *
 * Returns true if this call was "the first one" (and the event was sent).
 * Returns false if another request beat us to it, or the update failed.
 */
export async function trackFirstTimeServer<K extends EventName>(
  supabase: SupabaseClient,
  userId: string,
  flag: FirstEventFlag,
  name: K,
  props?: K extends keyof EventProps ? EventProps[K] : Record<string, unknown>,
): Promise<boolean> {
  try {
    // Atomic conditional update: only matches if flag is still false.
    const { data, error } = await supabase
      .from("profiles")
      .update({ [flag]: true })
      .eq("id", userId)
      .eq(flag, false)
      .select("id")
      .maybeSingle();

    // If the column doesn't exist yet, silently bail — this is best-effort
    // and we don't want to block the user on a missing migration.
    if (error && /column.*does not exist|undefined column/i.test(error.message)) {
      return false;
    }
    if (error || !data) return false;

    await trackServer(userId, name, props);
    return true;
  } catch (err) {
    console.error(`[analytics] trackFirstTimeServer(${name}) failed:`, err);
    return false;
  }
}
