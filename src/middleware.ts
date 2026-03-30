import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

const AUTH_ROUTES = ["/login", "/signup", "/forgot-password"];

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  let response = NextResponse.next({
    request: { headers: request.headers },
  });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => {
            request.cookies.set(name, value);
          });
          response = NextResponse.next({
            request: { headers: request.headers },
          });
          cookiesToSet.forEach(({ name, value, options }) => {
            response.cookies.set(name, value, options);
          });
        },
      },
    }
  );

  // Refresh session — critical for @supabase/ssr to work
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const isAuthRoute = AUTH_ROUTES.some((r) => pathname.startsWith(r));
  const isOnboarding = pathname.startsWith("/onboarding");
  const isDashboard = pathname.startsWith("/dashboard");
  const isPortal = pathname.startsWith("/portal");
  const isRoot = pathname === "/";

  // Portal pages are public — skip auth entirely
  if (isPortal) return response;

  // --- NOT AUTHENTICATED ---
  if (!user) {
    if (isAuthRoute) return response;
    // Everything else → login
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    return NextResponse.redirect(url);
  }

  // --- AUTHENTICATED — check onboarding from profiles table ---
  // Uses the authenticated session client (GRANTs applied on profiles)
  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("onboarding_completed")
    .eq("id", user.id)
    .single();

  // If profile query failed (DB error, PostgREST schema cache reload after
  // DDL, etc.) do NOT redirect to onboarding — let the user through.
  if (profileError) {
    console.warn("[middleware] profiles query failed, skipping onboarding check:", profileError.message);
    return response;
  }

  const onboardingDone = profile?.onboarding_completed === true;

  // On auth pages (login/signup/forgot) → redirect away
  if (isAuthRoute) {
    const url = request.nextUrl.clone();
    url.pathname = onboardingDone ? "/dashboard/chat" : "/onboarding";
    return NextResponse.redirect(url);
  }

  // Root → redirect based on onboarding
  if (isRoot) {
    const url = request.nextUrl.clone();
    url.pathname = onboardingDone ? "/dashboard/chat" : "/onboarding";
    return NextResponse.redirect(url);
  }

  // Onboarding NOT done + on dashboard → force onboarding
  if (!onboardingDone && isDashboard) {
    const url = request.nextUrl.clone();
    url.pathname = "/onboarding";
    return NextResponse.redirect(url);
  }

  // Onboarding done + on /onboarding → send to chat
  if (onboardingDone && isOnboarding) {
    const url = request.nextUrl.clone();
    url.pathname = "/dashboard/chat";
    return NextResponse.redirect(url);
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|logo.png|hero-background.*|api/).*)",
  ],
};
