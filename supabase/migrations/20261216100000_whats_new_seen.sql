-- "What's new" popup: remember, per account, when the user last dismissed it.
-- Announcements published after this moment are shown on their next visit.
--
-- New accounts default to now(), so they never see announcements that predate
-- them. Existing accounts are backfilled to 1 Dec 2026, so they still get the
-- first announcements we ship.
alter table public.profiles
  add column whats_new_seen_at timestamptz not null default now();

update public.profiles set whats_new_seen_at = '2026-12-01T00:00:00Z';
