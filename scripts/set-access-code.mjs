#!/usr/bin/env node
// Sets the access code. Unchanged since Phase 5 "gift mode" (2026-09-03) —
// access_codes is still keyed by month and this script still writes
// {month, code_hash} exactly as before. What changed is how the code gets
// CHECKED (src/lib/actions/access-code.ts now always compares against
// whichever row is most recent by month, not "this month's" row
// specifically) — so running this once sets an evergreen code that keeps
// working indefinitely, with no need to re-run it every month.
//
// RECOMMENDED: run it with just the code, no month argument — that always
// stamps the current month, which is guaranteed to be the new latest row.
// If you pass an explicit month older than the latest one already in
// access_codes, this script now REFUSES and exits (QA fix, 2026-09-03):
// verifyAccessCode only ever checks the latest row, so a code written under
// an older month would be saved but never actually checked — a silent
// no-op that looked like it worked. Run it again later (omitting the month
// argument, or with today's month or later) only if you actually want to
// change the code.
//
// Usage:
//   node scripts/set-access-code.mjs <plaintext-code> [YYYY-MM]
//
// If the month is omitted, defaults to the current month in Asia/Singapore.
// Reads NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY from
// .env.local in the project root.

import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import bcrypt from "bcryptjs";
import { createClient } from "@supabase/supabase-js";

const projectRoot = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const envPath = path.join(projectRoot, ".env.local");

loadEnvFile(envPath);

function loadEnvFile(filePath) {
  if (typeof process.loadEnvFile === "function") {
    try {
      process.loadEnvFile(filePath);
      return;
    } catch {
      // fall through to manual parsing below
    }
  }

  if (!existsSync(filePath)) return;

  for (const line of readFileSync(filePath, "utf8").split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!(key in process.env)) process.env[key] = value;
  }
}

function currentMonthSGT() {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Singapore",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(new Date());
  const year = parts.find((p) => p.type === "year").value;
  const month = parts.find((p) => p.type === "month").value;
  return `${year}-${month}`;
}

async function main() {
  const [, , code, monthArg] = process.argv;

  if (!code) {
    console.error("Usage: node scripts/set-access-code.mjs <code> [YYYY-MM]");
    process.exit(1);
  }

  const month = monthArg ?? currentMonthSGT();

  if (!/^\d{4}-\d{2}$/.test(month)) {
    console.error(`Month must look like 'YYYY-MM', got: ${month}`);
    process.exit(1);
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceRoleKey || url.includes("your-project-ref")) {
    console.error(
      "NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY are missing or still " +
        "placeholder values in .env.local. Fill them in with your real Supabase " +
        "project values first."
    );
    process.exit(1);
  }

  // Codes are case-insensitive: normalize to uppercase + trim before hashing,
  // matching the normalization applied when verifying (src/lib/actions/access-code.ts).
  const normalizedCode = code.trim().toUpperCase();
  const codeHash = bcrypt.hashSync(normalizedCode, 10);

  const supabase = createClient(url, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  // QA fix (2026-09-03): verifyAccessCode (src/lib/actions/access-code.ts)
  // always checks the LATEST access_codes row by month — writing a row
  // under a month OLDER than the current latest would succeed silently but
  // never actually be checked by anyone. `month` sorts correctly as a
  // plain string here since it's always zero-padded 'YYYY-MM'.
  const { data: latest, error: latestError } = await supabase
    .from("access_codes")
    .select("month")
    .order("month", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (latestError) {
    console.error("Failed to check the existing access code rows:", latestError.message);
    process.exit(1);
  }

  if (latest && month < latest.month) {
    console.error(
      `Refusing to set an access code for ${month} — that's older than the current latest row (${latest.month}). ` +
        "verifyAccessCode only ever checks the latest row, so this would be saved but silently never checked. " +
        "Omit the month argument (or pass today's month or later) to set the code."
    );
    process.exit(1);
  }

  const { error } = await supabase
    .from("access_codes")
    .upsert({ month, code_hash: codeHash }, { onConflict: "month" });

  if (error) {
    console.error("Failed to set access code:", error.message);
    process.exit(1);
  }

  console.log(`Access code for ${month} set successfully.`);
}

main();
