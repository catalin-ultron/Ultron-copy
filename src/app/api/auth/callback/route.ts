import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";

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
    const supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
    );
    const { data } = await supabase.auth.exchangeCodeForSession(code);

    if (data?.session?.user) {
      const userId = data.session.user.id;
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
