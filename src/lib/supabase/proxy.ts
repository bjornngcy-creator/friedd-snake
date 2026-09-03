import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

// Paths that don't require an authenticated user. An already-logged-in
// visitor gets bounced away from these to /dashboard (see below) — that's
// the right call for login/signup/forgot-password (nothing there is useful
// once you're already signed in), but NOT for /reset-password, which is
// handled separately below.
const PUBLIC_PATHS = ["/login", "/signup", "/forgot-password"];

// Paths that skip the auth redirect entirely, in BOTH directions —
// reachable whether or not the visitor currently has a session, and never
// force-redirected either way.
//
// /reset-password: Supabase's password-recovery email redirects the
// browser here, and the recovery session gets established CLIENT-SIDE
// (src/lib/supabase/client.ts's detectSessionInUrl, on by default) AFTER
// this proxy's server-side check already ran on the initial page request —
// so at the moment this check runs, the visitor still looks unauthenticated
// to `getClaims()` even on a perfectly valid, fresh recovery link. Treating
// it as a normal "public" path would be wrong too: PUBLIC_PATHS bounces an
// ALREADY-authenticated visitor to /dashboard, and once the recovery
// session finishes establishing itself a moment later, a reload of this
// same page would get bounced away before the student ever sets their new
// password. This path needs "never redirect, regardless of auth state,"
// which is its own category, not a fit for either existing list.
//
// /api/keepalive: hit daily by Vercel Cron, which never carries a session
// cookie and expects a plain 200, not a redirect either way.
const NO_REDIRECT_PATHS = ["/reset-password", "/api/keepalive"];

function matchesPath(pathname: string, paths: string[]) {
  return paths.some(
    (path) => pathname === path || pathname.startsWith(`${path}/`)
  );
}

/**
 * Refreshes the Supabase auth session on every request and does a coarse
 * "are you logged in at all" gate. The finer-grained monthly access-code
 * gate lives in src/app/(authed)/(gated)/layout.tsx — Next.js's own guidance
 * is to not rely on proxy alone for authorization, since a matcher change
 * can silently stop covering a route.
 */
export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  // Do not run code between createServerClient and getClaims() — this
  // verifies the JWT and refreshes it if needed. Skipping it can cause
  // users to be randomly logged out.
  const { data } = await supabase.auth.getClaims();
  const user = data?.claims;

  const pathname = request.nextUrl.pathname;

  if (matchesPath(pathname, NO_REDIRECT_PATHS)) {
    return supabaseResponse;
  }

  if (!user && !matchesPath(pathname, PUBLIC_PATHS)) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    return NextResponse.redirect(url);
  }

  if (user && matchesPath(pathname, PUBLIC_PATHS)) {
    const url = request.nextUrl.clone();
    url.pathname = "/dashboard";
    return NextResponse.redirect(url);
  }

  return supabaseResponse;
}
