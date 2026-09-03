# Owner notes — read this if you're wondering "does this thing still work?"

Written 2026-09-03, for Bjorn-in-two-years (or whoever else ends up looking
after this). Plain English, no developer background assumed. If a term
here is unfamiliar, that's fine — the point of this doc is that you
shouldn't need to know more than this to keep the app alive.

## What this app is

**Equity Compass** is a small web app for Invest With Bjorn students: they
sign up, unlock it with an access code, pick a stock ticker, and score it
against a structured investing framework, then optionally run a valuation
on it and track it in a simple portfolio planner. About 150 students use
it. It was built to run with **zero ongoing maintenance** — that's the
whole point of this note.

**Live at:** https://equitycompass.vercel.app — this is the URL to give
students/members. https://friedd-snake.vercel.app also still works (same
site, same deployment, added earlier) — both point at the same thing, just
give people the equitycompass one going forward.

## The accounts it runs on

Four accounts, all free tier, all under your control. Names only below —
no passwords or keys live in this file or anywhere in this repository.

- **GitHub** — holds the code (`bjornngcy-creator/friedd-snake`). Every
  change gets pushed here first.
- **Vercel** — hosts the live site. It watches the GitHub repo and
  redeploys automatically every time code is pushed to the `main` branch.
  You never manually deploy anything.
- **Supabase** — the database (student accounts, evaluations, portfolios,
  the access code). Free tier.
- **Finnhub** — the service that looks up a stock's current price and
  company name automatically when a student types in a ticker. Free tier.

## What runs itself (you don't have to do anything)

- **Deploys.** Push to GitHub `main` → Vercel rebuilds and republishes
  automatically. No manual deploy step, ever.
- **Keeping Supabase awake.** Free Supabase projects "pause" themselves
  after about a week of zero activity. A small scheduled job (Vercel Cron,
  configured in `vercel.json`) quietly pings the database once a day,
  every day, forever, so this never happens. Nothing to check, nothing to
  renew.
- **Ticker prices.** When a student looks up a stock, the price is cached
  for 24 hours so the app doesn't hammer Finnhub's free tier. This is
  automatic.
- **The access code.** As of September 2026, the access code is
  **evergreen** — a student enters it once, ever, and stays unlocked
  forever after. It used to reset every calendar month (a real ongoing
  chore); that's gone now. See below if you ever DO want to change the
  code (e.g., if it leaks somewhere you don't want it).
- **A dead price-lookup service.** If Finnhub's free key ever stops
  working (revoked, service shut down, whatever), the app doesn't break —
  students just get a small "enter the price manually" box on the
  evaluation page instead of an automatic price. Nothing else changes.
  See "If Finnhub dies" below.
- **Forgotten passwords.** Students can reset their own password via
  "Forgot password?" on the login page — no need to ever do this for them.
  The reset emails come from Supabase's own built-in sender, which is
  rate-limited on the free tier (a student who requests several resets in
  a row will just need to wait a few minutes between attempts).

## The one command you might actually need: changing the access code

If you ever want to set or change the access code (new cohort, code
leaked, whatever), this is the only thing on this list that takes a
manual step:

```bash
node scripts/set-access-code.mjs YOUR-NEW-CODE
```

Run it once, from a computer with this repo checked out and `.env.local`
filled in with your real Supabase keys (see `README.md` if you're setting
this up from scratch). That's it — the new code works immediately and
forever, no need to ever run it again unless you want to change the code
again. **Run it exactly like that, with no second argument** — don't add a
month after the code. The script will refuse to run if you ever do give it
a month that's older than the last one it used, so you can't accidentally
set a code that silently never works, but the simple form above is always
the right one.

## If students report the app is down

**1. Check if it's actually down.** Visit the site yourself first.

**2. If Supabase is the problem** (the app can't log in or load anything,
and it's been quiet for a while): open the Supabase dashboard for this
project. If it shows as "paused," click the **Restore** (or "Resume")
button. It takes about a minute or two to come back. This shouldn't
happen at all now that the daily keep-alive ping is running — if it does
anyway, that's worth a closer look (maybe the cron got disabled somehow),
but restoring it yourself is always the immediate fix.

**3. If Finnhub is the problem** (prices aren't showing up, or a new
ticker's price stays blank): there's nothing to do. The app already
degrades automatically — students get a manual price entry box instead,
and the app otherwise still works. If you want live prices back, you'd
need a working Finnhub API key in the Vercel project's environment
variables, but this is not urgent; the app functions without it.

**4. If a recent code change broke something:** every deploy is saved in
Vercel's "Deployments" tab. Find the last one that worked, click it, and
choose "Promote to Production" (wording may vary slightly by Vercel's UI
at the time) to roll back instantly. No code changes needed.

## Costs

$0/month. Every account above (GitHub, Vercel, Supabase, Finnhub) is on
its free tier, sized for ~150 students. If the student count grows a lot,
some of these free tiers could eventually need a paid plan — but that's a
"nice problem to have" and not something to pre-solve here.

## Where to look for more detail

- `README.md` — full setup instructions (for a fresh machine or a new
  Supabase project).
- `CLAUDE.md` — the technical brief for AI coding sessions working on this
  repo; has the fullest, most current picture of what's built and why.
