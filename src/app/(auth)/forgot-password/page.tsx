"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { createClient } from "@/lib/supabase/client";
import type { AuthError } from "@supabase/supabase-js";

/**
 * True neutral success message either way — no account enumeration.
 * Supabase's own resetPasswordForEmail response doesn't reveal whether the
 * email actually has an account (it succeeds regardless), so this is easy
 * to get right: the ONE thing worth surfacing differently is a rate-limit
 * error, since that's an operational fact about the app ("try again
 * later"), not information about whether this email has an account.
 */
function isRateLimitError(error: AuthError): boolean {
  return error.status === 429 || /rate limit/i.test(error.message);
}

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<"idle" | "pending" | "sent">("idle");
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setStatus("pending");
    setError(null);

    const supabase = createClient();

    // Same-origin redirect so this works from whichever domain the student
    // is actually on (both https://equitycompass.vercel.app and
    // https://friedd-snake.vercel.app currently serve the same deployment
    // — see CLAUDE.md). Both must be in Supabase Auth's Redirect URL
    // allowlist or the email link will fail even though this call succeeds.
    const redirectTo = `${window.location.origin}/reset-password`;

    const { error: resetError } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo,
    });

    if (resetError && isRateLimitError(resetError)) {
      setStatus("idle");
      setError("Too many reset attempts. Try again in a few minutes.");
      return;
    }

    // Any other error (including "user not found", if Supabase ever
    // surfaced one) is deliberately swallowed here — same neutral message
    // either way, so a failed lookup never tells a visitor which emails
    // have accounts.
    setStatus("sent");
  }

  return (
    <div>
      <h1 className="font-serif text-2xl text-foreground">Forgot your password?</h1>
      <p className="mt-1 text-sm text-secondary">
        Enter your email and we&apos;ll send you a link to reset it.
      </p>

      {status === "sent" ? (
        <p className="mt-6 rounded-md bg-emerald-50 px-3 py-2 text-sm text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-300">
          If that email has an account, a reset link is on its way.
        </p>
      ) : (
        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label htmlFor="email" className="block text-sm font-medium text-foreground">
              Email
            </label>
            <input
              id="email"
              name="email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1 w-full rounded-md border border-subtle bg-surface px-3 py-2 text-sm text-foreground focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent"
            />
          </div>

          {error && (
            <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950/30 dark:text-red-300">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={status === "pending"}
            className="w-full rounded-md bg-brand px-4 py-2 text-sm font-medium text-accent transition hover:bg-brand-dark disabled:opacity-60"
          >
            {status === "pending" ? "Sending…" : "Send reset link"}
          </button>
        </form>
      )}

      <p className="mt-6 text-center text-sm text-secondary">
        <Link href="/login" className="font-medium text-brand hover:underline dark:text-accent">
          ← Back to log in
        </Link>
      </p>
    </div>
  );
}
