import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

// Force dynamic (never statically cached/optimized away) — every hit must
// actually reach the handler and perform a real DB round-trip, or the whole
// point of this route (counting as activity to Supabase) is defeated.
export const dynamic = "force-dynamic";

/**
 * Phase 5 "gift mode" (2026-09-03, owner item 5) — Vercel Cron (see
 * vercel.json) hits this once a day so the free-tier Supabase project never
 * sits idle long enough to auto-pause (Supabase pauses a free project after
 * about a week with zero activity). A single, cheap, service-role read is
 * enough to count — no student data, no secrets, nothing from the query
 * result ever reaches the response body, so this is safe to leave publicly
 * reachable. It's explicitly exempted from the login gate in
 * src/lib/supabase/proxy.ts, since Vercel Cron never carries a session
 * cookie.
 *
 * Reads `framework_versions` rather than `access_codes` on purpose — the
 * latter holds bcrypt hashes; there's no reason for this route to ever
 * touch that table even read-only, when any other table works just as well
 * for "prove the DB is being talked to."
 *
 * Failures are swallowed on purpose: this is a best-effort ping nothing
 * else depends on. Vercel doesn't page anyone on a non-200 from a cron
 * target anyway, and a transient DB hiccup here isn't worth surfacing —
 * worst case, one day's ping does nothing and the next day's tries again.
 */
export async function GET() {
  try {
    const admin = createAdminClient();
    await admin.from("framework_versions").select("version").limit(1);
  } catch {
    // Best-effort — see doc comment above.
  }

  return NextResponse.json({ ok: true });
}
