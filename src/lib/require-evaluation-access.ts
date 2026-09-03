import "server-only";

import { createClient } from "@/lib/supabase/server";
import { hasAccess, isAdmin } from "@/lib/access";

// Phase 5 "gift mode" (2026-09-03): access no longer expires monthly, so
// this can no longer fire as an "expired" state for a student who already
// unlocked once — it now only fires for someone who has never redeemed a
// code at all. Copy updated accordingly; the constant name is left alone
// (single-file-internal, not worth a rename on top of everything else this
// round touches).
export const ACCESS_EXPIRED_ERROR =
  "You haven't unlocked access yet. Enter your access code to continue.";

/**
 * Authenticates the caller and enforces the same access gate the (gated)
 * layout and the evaluation/valuation/portfolio pages apply — admins
 * bypass it. Every mutating server action needs this, not just the page
 * render: without it, a student who was mid brute-force lockout (or had
 * never unlocked at all) could keep autosaving through the server actions
 * directly, since actions don't run through the page's redirect.
 *
 * Shared by src/lib/actions/evaluation.ts, src/lib/actions/valuation.ts,
 * and src/lib/actions/portfolio.ts — pulled out of evaluation.ts's own
 * "use server" file rather than exported from there, so it doesn't itself
 * become a client-callable server action (every export from a "use server"
 * file is one).
 */
export async function requireEvaluationAccess() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false as const, error: "Not authenticated." };
  }

  if (!(await isAdmin(supabase, user.id)) && !(await hasAccess(supabase, user.id))) {
    return { ok: false as const, error: ACCESS_EXPIRED_ERROR };
  }

  return { ok: true as const, supabase, userId: user.id };
}
