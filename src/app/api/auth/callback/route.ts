import { createClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { encrypt } from "@/lib/encryption";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

function generateWorkspaceCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "UTR-";
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

export async function GET(request: Request) {
  const requestUrl = new URL(request.url);
  const code = requestUrl.searchParams.get("code");

  // Resolve the public base URL — request.url can resolve to 0.0.0.0:8080
  // inside Cloud Run when forwarded headers aren't honored.
  const forwardedHost = request.headers.get("x-forwarded-host");
  const forwardedProto = request.headers.get("x-forwarded-proto");
  const baseUrl =
    process.env.NEXT_PUBLIC_APP_URL ||
    (forwardedHost ? `${forwardedProto || "https"}://${forwardedHost}` : `${requestUrl.protocol}//${requestUrl.host}`);

  if (code) {
    const cookieStore = await cookies();
    const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value, options }) => {
            cookieStore.set(name, value, options);
          });
        },
      },
    });
    const { data } = await supabase.auth.exchangeCodeForSession(code);

    if (data?.session?.user) {
      const userId = data.session.user.id;
      const providerToken = data.session.provider_token;
      const providerRefreshToken = data.session.provider_refresh_token;

      // Use the authenticated SSR client (has user session after exchangeCodeForSession)
      const { data: existing } = await supabase
        .from("profiles")
        .select("id, onboarding_completed")
        .eq("id", userId)
        .single();

      if (!existing) {
        // New user — create profile, send to onboarding
        await supabase.from("profiles").insert({
          id: userId,
          full_name:
            data.session.user.user_metadata?.full_name ||
            data.session.user.user_metadata?.name ||
            null,
          plan: "free",
          workspace_code: generateWorkspaceCode(),
          onboarding_completed: false,
        });

        // Server-truth signup_completed for OAuth path (Google etc.)
        void (async () => {
          try {
            const { trackFirstTimeServer } = await import("@/lib/analytics/server");
            const { Events } = await import("@/lib/analytics/events");
            await trackFirstTimeServer(supabase, userId, "has_completed_signup", Events.SIGNUP_COMPLETED, {
              method: (data.session.user.app_metadata?.provider as "email" | "google") || "email",
              email: data.session.user.email || undefined,
            });
          } catch (e) {
            console.error("[analytics] signup_completed (oauth callback):", e);
          }
        })();
      }

      // If user signed in with Google and we have a provider token,
      // save it to google_tokens so integrations page shows "Connected"
      const isGoogleProvider =
        data.session.user.app_metadata?.provider === "google" ||
        data.session.user.app_metadata?.providers?.includes("google");

      if (isGoogleProvider && providerToken) {
        try {
          const adminDb = createClient(supabaseUrl, supabaseServiceKey);

          const encryptedAccessToken = encrypt(providerToken);
          const encryptedRefreshToken = providerRefreshToken
            ? encrypt(providerRefreshToken)
            : null;
          const tokenExpiry = new Date(
            Date.now() + 3600 * 1000
          ).toISOString();
          const googleEmail = data.session.user.email || null;
          // Only store the scopes Supabase actually grants during login (openid email profile).
          // Sensitive Gmail/Calendar scopes are requested separately via /api/google/auth
          // when the user explicitly clicks "Connect Google" in integrations.
          const scopes = "openid email profile";
          const now = new Date().toISOString();

          // Upsert google_tokens with proper conflict handling
          const tokenData: Record<string, unknown> = {
            user_id: userId,
            access_token: encryptedAccessToken,
            token_expiry: tokenExpiry,
            scopes,
            google_email: googleEmail,
            updated_at: now,
          };
          if (encryptedRefreshToken) {
            tokenData.refresh_token = encryptedRefreshToken;
          }
          await adminDb
            .from("google_tokens")
            .upsert(tokenData, { onConflict: "user_id" });

          // Sensitive scopes temporarily disabled — Google verification pending.
          // Don't register gmail/google_calendar integrations until scopes are re-enabled.
          // const integrationRows = ["gmail", "google_calendar"].map((provider) => ({
          //   user_id: userId,
          //   provider,
          //   status: "active",
          //   updated_at: now,
          // }));
          // await adminDb
          //   .from("integrations")
          //   .upsert(integrationRows, { onConflict: "user_id,provider" });

          console.log(
            "[Auth Callback] Saved Google tokens for user:",
            userId.substring(0, 8) + "...",
            "email:",
            googleEmail
          );
        } catch (err) {
          // Don't block login if token save fails
          console.error(
            "[Auth Callback] Failed to save Google tokens:",
            err instanceof Error ? err.message : String(err)
          );
        }
      }

      // Redirect based on onboarding status
      if (!existing) {
        return NextResponse.redirect(`${baseUrl}/onboarding`);
      }
      if (existing.onboarding_completed) {
        return NextResponse.redirect(`${baseUrl}/dashboard/chat`);
      } else {
        return NextResponse.redirect(`${baseUrl}/onboarding`);
      }
    }
  }

  return NextResponse.redirect(`${baseUrl}/dashboard/chat`);
}
