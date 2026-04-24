"use client";

// ============================================================
// IdentifyUser — subscribes to Supabase auth state and keeps
// PostHog identity in sync.
//
// Mount this once inside any authenticated layout (e.g. the
// /dashboard layout). On SIGNED_IN we call posthog.identify(user.id,
// traits). On SIGNED_OUT we call posthog.reset() so the next anon
// session doesn't leak into the logged-out user's profile.
// ============================================================

import { useEffect } from "react";
import { supabase } from "@/lib/supabase";
import { identify, resetIdentity } from "@/lib/analytics/track";

export default function IdentifyUser() {
  useEffect(() => {
    let cancelled = false;

    // Initial sync on mount.
    (async () => {
      try {
        const { data } = await supabase.auth.getUser();
        if (cancelled) return;
        if (data.user) {
          identify(data.user.id, {
            email: data.user.email,
            email_domain: (data.user.email || "").split("@")[1] || undefined,
          });
        }
      } catch {
        // noop
      }
    })();

    // Keep-in-sync subscription.
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_IN" && session?.user) {
        identify(session.user.id, {
          email: session.user.email,
          email_domain: (session.user.email || "").split("@")[1] || undefined,
        });
      } else if (event === "SIGNED_OUT") {
        resetIdentity();
      }
    });

    return () => {
      cancelled = true;
      sub.subscription.unsubscribe();
    };
  }, []);

  return null;
}
