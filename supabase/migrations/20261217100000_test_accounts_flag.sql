-- Mark demo/test accounts so they can be told apart from real users
-- (e.g. to filter them out of stats). Accounts made by
-- scripts/seed-test-data.mjs are flagged here; the script sets it on new ones.
alter table public.profiles
  add column is_test boolean not null default false;

update public.profiles set is_test = true
where username in (
  'alice', 'ben', 'chloe', 'david', 'emma', 'felix', 'gina', 'hugo',
  'iris', 'jack', 'karim', 'lena', 'mia', 'noah', 'omar', 'paula'
);
