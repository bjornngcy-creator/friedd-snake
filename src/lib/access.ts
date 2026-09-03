import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * True if this user has EVER redeemed an access code.
 *
 * Phase 5 "gift mode" (2026-09-03): grants no longer expire monthly. This
 * used to be `hasCurrentMonthAccess`, filtered to `user_access.month ===
 * currentMonthSGT()` — a student's unlock silently lapsed the moment the
 * calendar month rolled over, forcing a fresh code every month. Renamed and
 * changed to a month-agnostic "any redemption, ever" check: once unlocked,
 * always unlocked, going forward. No migration needed — `user_access.month`
 * still exists in the schema and is still written on redemption (see
 * verifyAccessCode in src/lib/actions/access-code.ts), it's just no longer
 * read as an expiry gate here; it's now purely a historical "which month
 * did they first unlock" marker. Every prior redemption (any past month)
 * is retroactively evergreen the moment this ships — no backfill required.
 */
export async function hasAccess(
  supabase: SupabaseClient,
  userId: string
): Promise<boolean> {
  const { data } = await supabase
    .from("user_access")
    .select("user_id")
    .eq("user_id", userId)
    .limit(1)
    .maybeSingle();

  return Boolean(data);
}

/** True if this user's profile has is_admin set. */
export async function isAdmin(
  supabase: SupabaseClient,
  userId: string
): Promise<boolean> {
  const { data } = await supabase
    .from("profiles")
    .select("is_admin")
    .eq("id", userId)
    .maybeSingle();

  return Boolean(data?.is_admin);
}
