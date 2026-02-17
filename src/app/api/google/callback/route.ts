import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";

export async function GET(request: Request) {
  const requestUrl = new URL(request.url);
  const code = requestUrl.searchParams.get("code");

  if (code) {
    // Exchange the authorization code for tokens
    const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: process.env.GOOGLE_CLIENT_ID!,
        client_secret: process.env.GOOGLE_CLIENT_SECRET!,
        redirect_uri: `${requestUrl.origin}/api/google/callback`,
        grant_type: "authorization_code",
      }),
    });

    const tokens = await tokenResponse.json();

    if (tokens.refresh_token) {
      // Get the user's session
      const supabase = createClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
        {
          global: {
            headers: {
              Cookie: request.headers.get("cookie") || "",
            },
          },
        }
      );

      const { data: { session } } = await supabase.auth.getSession();

      if (session?.user) {
        // Store the Google tokens in the integrations table
        const existing = await supabase
          .from("integrations")
          .select("id")
          .eq("user_id", session.user.id)
          .eq("provider", "google")
          .single();

        const integrationData = {
          user_id: session.user.id,
          provider: "google",
          status: "active",
          metadata: {
            access_token: tokens.access_token,
            refresh_token: tokens.refresh_token,
            expires_in: tokens.expires_in,
            token_type: tokens.token_type,
            scope: tokens.scope,
          },
          updated_at: new Date().toISOString(),
        };

        if (existing.data) {
          await supabase
            .from("integrations")
            .update(integrationData)
            .eq("id", existing.data.id);
        } else {
          await supabase.from("integrations").insert(integrationData);
        }
      }
    }
  }

  return NextResponse.redirect(new URL("/dashboard/integrations", request.url));
}
