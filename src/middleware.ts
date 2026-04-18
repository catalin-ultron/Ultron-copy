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
  const isPortal = pathname.startsWith("/portal");
  const isSign = pathname.startsWith("/sign");
  const isDeal = pathname === "/deal" || pathname.startsWith("/deal/");
  const isEnterprise = pathname === "/enterprise" || pathname.startsWith("/enterprise/");
  const isRoot = pathname === "/";

  // Portal, signing, and marketing pages are public — skip auth entirely
  if (isPortal || isSign || isDeal || isEnterprise) return response;

  // --- NOT AUTHENTICATED ---
  if (!user) {
    if (isAuthRoute || isRoot) return response; // landing page is public
    // Everything else → login
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    return NextResponse.redirect(url);
  }

  // --- AUTHENTICATED ---
  // On auth pages or onboarding → go to dashboard (landing/marketing stays visible)
  if (isAuthRoute || isOnboarding) {
    const url = request.nextUrl.clone();
    url.pathname = "/dashboard/chat";
    return NextResponse.redirect(url);
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|logo.png|newlogo.png|hero-background.*|api/|sign/).*)",
  ],
};
