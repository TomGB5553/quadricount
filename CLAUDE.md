@AGENTS.md

## What's new popups (standing rule)

Whenever you finish a **user-visible feature** (something a user would notice or
need to learn, not a bug fix, refactor, or small polish tweak), before wrapping up:

1. Add an announcement to the top of `ANNOUNCEMENTS` in `src/lib/whats-new.ts`
   with `status: "draft"`, one slide per feature. Each slide is a real
   tutorial, not text: an animated `demo` (add it to
   `src/components/WhatsNewDemos.tsx`: a few frames replicating the real
   screens, labels taken from `src/lib/i18n/dictionaries.ts`, with the finger
   tapping each step), one 2–6 word caption per step in EN **and** FR (French
   uses "tu"), and a `cta` ("Essayer") that opens the feature, using `{group}`
   for the user's most recent group. No paragraphs.
2. Preview it on this session's dev server at `/whats-new/<id>` and take
   screenshots (mobile viewport, both languages).
3. Show the screenshots to the user and ask them to validate the text. Never set
   `status: "live"` without their explicit approval.
4. Once approved: `status: "live"`, `publishedAt` = the current UTC time
   (e.g. "2026-12-17T14:15:00Z", not just a date: a bare date is midnight, so
   anyone who dismissed a popup earlier that day would miss it). Users who
   dismissed the popup before that date see it on their next visit.

If unsure whether a change deserves a popup, ask. If a draft for an
unreleased feature already exists, extend it instead of adding a second one.

## Database migrations

Apply migrations with `node scripts/db-migrate.mjs` (HTTPS, port 443; needs
`SUPABASE_ACCESS_TOKEN` in `.env.local`). `npx supabase db push` uses Postgres
ports 5432/6543, which the user's usual network blocks: it hangs and times out.
