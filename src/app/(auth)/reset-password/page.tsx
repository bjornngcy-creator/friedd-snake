"use client";

import Link from "next/link";
import { Suspense, useEffect, useMemo, useState, type FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

// useSearchParams() requires a Suspense boundary around whatever reads it,
// or Next tries to statically prerender this page and fails the build —
// this page has no server data anyway, so the fallback only ever shows for
// an instant.
export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<CheckingState />}>
      <ResetPasswordForm />
    </Suspense>
  );
}

function ResetPasswordForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const supabase = useMemo(() => createClient(), []);

  // Supabase's own /verify endpoint redirects an expired or already-used
  // recovery link back here with ?error=... instead of a session — read
  // that during render (not inside the effect below, which would mean
  // calling setState synchronously as the very first thing the effect
  // does — a lint-flagged anti-pattern, react-hooks/set-state-in-effect)
  // so the initial state is already correct on the very first render.
  const hasErrorParam = Boolean(searchParams.get("error") || searchParams.get("error_code"));

  const [sessionStatus, setSessionStatus] = useState<"checking" | "ready" | "invalid">(() =>
    hasErrorParam ? "invalid" : "checking"
  );
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    // Already resolved to "invalid" from the URL's error param above —
    // nothing left for this effect to do.
    if (hasErrorParam) return;

    // The recovery session is established CLIENT-SIDE by this same browser
    // client (src/lib/supabase/client.ts's createBrowserClient, which
    // defaults detectSessionInUrl to true) — deliberately flow-agnostic:
    // this works whether the project is configured for the PKCE `?code=`
    // redirect or the classic `#access_token=...&type=recovery` hash,
    // since supabase-js handles either internally and always dispatches
    // the same PASSWORD_RECOVERY event once it's done. That's the
    // documented Supabase pattern for a recovery landing page — listen for
    // the event rather than parsing the URL ourselves.
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") setSessionStatus("ready");
    });

    // Covers the race where the exchange already finished (and the event
    // already fired) before this listener attached.
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) setSessionStatus((s) => (s === "checking" ? "ready" : s));
    });

    // Neither a session nor the event showed up in a reasonable window —
    // treat the link as invalid rather than leaving the student on a form
    // that will never work.
    const timeout = setTimeout(() => {
      setSessionStatus((s) => (s === "checking" ? "invalid" : s));
    }, 5000);

    return () => {
      subscription.unsubscribe();
      clearTimeout(timeout);
    };
  }, [supabase, hasErrorParam]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (password.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords don't match.");
      return;
    }

    setSubmitting(true);
    const { error: updateError } = await supabase.auth.updateUser({ password });
    setSubmitting(false);

    if (updateError) {
      setError(updateError.message);
      return;
    }

    // The recovery flow already signed the student in — straight to the
    // dashboard, no separate login step.
    router.push("/dashboard?password-reset=1");
  }

  if (sessionStatus === "invalid") {
    return (
      <div>
        <h1 className="font-serif text-2xl text-foreground">Link expired</h1>
        <p className="mt-1 text-sm text-secondary">
          This password reset link is invalid or has expired.
        </p>
        <p className="mt-6 text-center text-sm text-secondary">
          <Link href="/forgot-password" className="font-medium text-brand hover:underline dark:text-accent">
            Request a new link
          </Link>
        </p>
      </div>
    );
  }

  if (sessionStatus === "checking") {
    return <CheckingState />;
  }

  return (
    <div>
      <h1 className="font-serif text-2xl text-foreground">Reset your password</h1>
      <p className="mt-1 text-sm text-secondary">Choose a new password for your account.</p>

      <form onSubmit={handleSubmit} className="mt-6 space-y-4">
        <div>
          <label htmlFor="password" className="block text-sm font-medium text-foreground">
            New password
          </label>
          <input
            id="password"
            name="password"
            type="password"
            required
            minLength={6}
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="mt-1 w-full rounded-md border border-subtle bg-surface px-3 py-2 text-sm text-foreground focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent"
          />
          <p className="mt-1 text-xs text-tertiary">At least 6 characters.</p>
        </div>

        <div>
          <label htmlFor="confirmPassword" className="block text-sm font-medium text-foreground">
            Confirm new password
          </label>
          <input
            id="confirmPassword"
            name="confirmPassword"
            type="password"
            required
            minLength={6}
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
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
          disabled={submitting}
          className="w-full rounded-md bg-brand px-4 py-2 text-sm font-medium text-accent transition hover:bg-brand-dark disabled:opacity-60"
        >
          {submitting ? "Saving…" : "Set new password"}
        </button>
      </form>
    </div>
  );
}

function CheckingState() {
  return (
    <div>
      <h1 className="font-serif text-2xl text-foreground">Reset your password</h1>
      <p className="mt-1 text-sm text-secondary">Checking your link…</p>
    </div>
  );
}
