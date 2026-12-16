@AGENTS.md

## What's new popups (standing rule)

Whenever you finish a **user-visible feature** (something a user would notice or
need to learn, not a bug fix, refactor, or small polish tweak), before wrapping up:

1. Add an announcement to the top of `ANNOUNCEMENTS` in `src/lib/whats-new.ts`
   with `status: "draft"`: 1–3 slides in EN **and** FR (French uses "tu"). Keep
   it minimal: a title + ONE short line (≈ 10 words) per slide, plus a `hint`
   chip showing where to find it with the real button labels from
   `src/lib/i18n/dictionaries.ts` (e.g. "+ › 🎁 Cadeau"). No paragraphs. Add a `cta` only if
   there is one page everyone can go to (not a group-specific URL).
2. Preview it on this session's dev server at `/whats-new/<id>` and take
   screenshots (mobile viewport, both languages).
3. Show the screenshots to the user and ask them to validate the text. Never set
   `status: "live"` without their explicit approval.
4. Once approved: `status: "live"`, `publishedAt` = today's date. Users who
   dismissed the popup before that date see it on their next visit.

If unsure whether a change deserves a popup, ask. If a draft for an
unreleased feature already exists, extend it instead of adding a second one.

## Database migrations

Apply migrations with `node scripts/db-migrate.mjs` (HTTPS, port 443; needs
`SUPABASE_ACCESS_TOKEN` in `.env.local`). `npx supabase db push` uses Postgres
ports 5432/6543, which the user's usual network blocks: it hangs and times out.
