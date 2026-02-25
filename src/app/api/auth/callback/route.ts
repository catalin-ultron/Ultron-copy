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
          const scopes =
            "openid email profile https://www.googleapis.com/auth/gmail.send https://www.googleapis.com/auth/gmail.readonly";
          const now = new Date().toISOString();

          // Upsert google_tokens — use .limit(1) not .single() to avoid PGRST116
          const { data: existingTokenRows } = await adminDb
            .from("google_tokens")
            .select("id")
            .eq("user_id", userId)
            .limit(1);
          const existingToken = existingTokenRows?.[0] ?? null;

          if (existingToken) {
            const updateData: Record<string, unknown> = {
              access_token: encryptedAccessToken,
              token_expiry: tokenExpiry,
              scopes,
              google_email: googleEmail,
              updated_at: now,
            };
            if (encryptedRefreshToken) {
              updateData.refresh_token = encryptedRefreshToken;
            }
            await adminDb
              .from("google_tokens")
              .update(updateData)
              .eq("user_id", userId);
          } else {
            await adminDb.from("google_tokens").insert({
              user_id: userId,
              access_token: encryptedAccessToken,
              refresh_token: encryptedRefreshToken || "",
              token_expiry: tokenExpiry,
              scopes,
              google_email: googleEmail,
            });
          }

          // Upsert gmail + google_calendar integrations — use .limit(1) not .single()
          for (const provider of ["gmail", "google_calendar"]) {
            const { data: existingIntRows } = await adminDb
              .from("integrations")
              .select("id")
              .eq("user_id", userId)
              .eq("provider", provider)
              .limit(1);
            const existingInt = existingIntRows?.[0] ?? null;

            if (existingInt) {
              await adminDb
                .from("integrations")
                .update({ status: "active", updated_at: now })
                .eq("user_id", userId)
                .eq("provider", provider);
            } else {
              await adminDb.from("integrations").insert({
                user_id: userId,
                provider,
                status: "active",
              });
            }
          }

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
        return NextResponse.redirect(new URL("/onboarding", request.url));
      }
      if (existing.onboarding_completed) {
        return NextResponse.redirect(new URL("/dashboard", request.url));
      } else {
        return NextResponse.redirect(new URL("/onboarding", request.url));
      }
    }
  }

  return NextResponse.redirect(new URL("/dashboard", request.url));
}
