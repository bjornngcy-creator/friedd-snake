#!/usr/bin/env node
// Phase 4 — golden test for the one new pure computation the Portfolio Plan
// introduces: capital-based-on-allocation (the sheet's §4 says this formula
// doesn't actually exist anywhere in the source spreadsheet — it's the one
// reasonable formula to add per the spec). Also covers normalization
// (20-row cap, malformed input) and the soft over-100% allocation warning,
// same "assert the pure engine in isolation" pattern as
// verify-valuation.mjs / verify-display-groups.mjs.

import {
  MAX_POSITIONS,
  capitalForAllocation,
  formatCapital,
  isOverAllocated,
  normalizePortfolio,
  totalAllocationPct,
} from "../src/lib/portfolio.ts";

function assertEqual(actual, expected, label) {
  const same = JSON.stringify(actual) === JSON.stringify(expected);
  if (!same) {
    console.error(`FAIL: ${label}`);
    console.error(`  expected: ${JSON.stringify(expected)}`);
    console.error(`  actual:   ${JSON.stringify(actual)}`);
    process.exitCode = 1;
    return false;
  }
  console.log(`  ok: ${label}`);
  return true;
}

let ok = true;

console.log("=== capitalForAllocation ===");
ok = assertEqual(capitalForAllocation(10000, 0.25), 2500, "10,000 x 25% = 2,500") && ok;
ok = assertEqual(capitalForAllocation(null, 0.25), null, "missing total capital -> null") && ok;
ok = assertEqual(capitalForAllocation(10000, undefined), null, "missing allocation -> null") && ok;
ok = assertEqual(formatCapital(2500), "$2,500", "formatCapital thousands-separates, whole dollars") && ok;
ok = assertEqual(formatCapital(1234.6), "$1,235", "formatCapital rounds to whole dollars") && ok;
ok = assertEqual(formatCapital(null), "—", "formatCapital null -> dash") && ok;

console.log("\n=== totalAllocationPct / isOverAllocated ===");
const positions = [
  { ticker: "GOOGL", allocation_pct: 0.4, strategy: "" },
  { ticker: "META", allocation_pct: 0.3, strategy: "" },
  { ticker: "", allocation_pct: undefined, strategy: "" }, // blank row, doesn't blow up the sum
];
ok = assertEqual(totalAllocationPct(positions), 0.7, "sums allocation across positions, skips blanks") && ok;
ok = assertEqual(isOverAllocated(positions), false, "70% total is not over-allocated") && ok;

const overPositions = [
  { ticker: "GOOGL", allocation_pct: 0.6, strategy: "" },
  { ticker: "META", allocation_pct: 0.6, strategy: "" },
];
ok = assertEqual(totalAllocationPct(overPositions), 1.2, "120% total sums correctly") && ok;
ok = assertEqual(isOverAllocated(overPositions), true, "over 100% is flagged (soft warning only, never blocking)") && ok;
ok = assertEqual(isOverAllocated([{ ticker: "X", allocation_pct: 1, strategy: "" }]), false, "exactly 100% is NOT over-allocated") && ok;

console.log("\n=== normalizePortfolio ===");
ok = assertEqual(normalizePortfolio(null), { total_capital: undefined, benchmark_ticker: "", positions: [] }, "null input -> empty shape, no crash") && ok;

const tooMany = Array.from({ length: 25 }, (_, i) => ({ ticker: `T${i}`, allocation_pct: 0.01, strategy: "" }));
const normalized = normalizePortfolio({ total_capital: "50000", benchmark_ticker: "spy", positions: tooMany });
ok = assertEqual(normalized.positions.length, MAX_POSITIONS, "25 positions capped at MAX_POSITIONS (20)") && ok;
ok = assertEqual(normalized.total_capital, 50000, "total_capital coerced from a numeric string") && ok;
ok = assertEqual(normalized.benchmark_ticker, "SPY", "benchmark ticker uppercased") && ok;

const malformedPosition = normalizePortfolio({ positions: ["not an object", { ticker: "  aapl  ", allocation_pct: "12.5" }] });
ok = assertEqual(malformedPosition.positions[0], { ticker: "", allocation_pct: undefined, strategy: "" }, "a non-object position row normalizes to an empty row instead of crashing") && ok;
ok = assertEqual(malformedPosition.positions[1].ticker, "AAPL", "position ticker trimmed + uppercased") && ok;
ok = assertEqual(malformedPosition.positions[1].allocation_pct, 12.5, "position allocation coerced from a numeric string") && ok;

console.log(ok ? "\nAll assertions passed." : "\nSome assertions FAILED.");
if (!ok) process.exit(1);
