export default function AuthLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center bg-brand px-4 py-16">
      <div className="mb-8 text-center">
        <div className="font-serif text-3xl text-accent">Equity Compass</div>
        {/* De-branded 2026-09-03 — see the credit-line comment below for
            why text-muted, not text-tertiary, is used on this bar. */}
        <div className="mt-1 text-xs font-medium uppercase tracking-widest text-muted">
          STOCK EVALUATOR
        </div>
        <p className="mx-auto mt-3 max-w-xs text-sm text-muted">
          Score every stock you&apos;re considering against a structured framework.
        </p>
      </div>
      <div className="w-full max-w-sm rounded-xl bg-background p-8 shadow-xl">
        {children}
      </div>

      {/* Owner-requested credit line (2026-08-27), unobtrusive by design.
          text-muted (not text-tertiary) to match every other bit of copy
          sitting directly on this bg-brand background above (the "STOCK
          EVALUATOR" label and description) — text-tertiary is tuned for
          secondary text on a light card surface, not this dark bar, and
          would be low-contrast here. No link for now — the owner may want
          this pointed at investwithbjorn.com later. */}
      <p className="mt-6 text-xs text-muted">Created by Bjorn</p>
    </div>
  );
}
