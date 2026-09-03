import Link from "next/link";
import { signOut } from "@/lib/actions/auth";
import { ThemeToggle } from "@/components/theme-toggle";

export function Nav({ email }: { email: string | null | undefined }) {
  return (
    <header className="border-b border-white/10 bg-brand">
      <div className="mx-auto max-w-5xl px-4 py-4 sm:px-6">
        <div className="flex items-center justify-between">
          <Link href="/dashboard" className="group flex items-baseline gap-2">
            <span className="font-serif text-lg tracking-tight text-accent transition group-hover:text-accent-dark">
              Equity Compass
            </span>
            {/* De-branded 2026-09-03 (owner is leaving the company that owns
                the "FRIEDD SNAKE" framework name — nothing company-tied may
                stay student-facing; the app's own name, Equity Compass,
                and the neutral scoring structure underneath are unaffected). */}
            <span className="hidden text-[11px] font-medium uppercase tracking-widest text-muted sm:inline">
              STOCK EVALUATOR
            </span>
          </Link>

          <div className="flex items-center gap-3">
            {email && <span className="hidden text-sm text-muted sm:inline">{email}</span>}
            <ThemeToggle />
            <form action={signOut}>
              <button
                type="submit"
                className="rounded-md border border-white/15 px-3 py-1.5 text-sm font-medium text-muted transition hover:border-accent hover:text-accent"
              >
                Log out
              </button>
            </form>
          </div>
        </div>

        {/* Phase 4 — Portfolio, next to Dashboard. A second row (rather than
            squeezing into the row above) keeps every element reachable at
            375px without the logo/email/theme-toggle/logout cluster
            overflowing. */}
        <nav className="mt-3 flex items-center gap-4 text-sm font-medium">
          <Link href="/dashboard" className="text-muted transition hover:text-accent">
            Dashboard
          </Link>
          <Link href="/portfolio" className="text-muted transition hover:text-accent">
            Portfolio
          </Link>
        </nav>
      </div>
    </header>
  );
}
