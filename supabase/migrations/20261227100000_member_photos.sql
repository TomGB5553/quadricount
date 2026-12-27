-- Photos of group members: a round face crop for avatars and a tall one for the
-- hidden swipe mode. Private to the group: only its signed-in members can read
-- them, and nobody can write them from the app (they are added by hand).
create table public.member_photos (
  member_id uuid primary key references public.group_members (id) on delete cascade,
  face text not null, -- base64 webp, 160x160
  card text not null, -- base64 webp, 690x1150
  created_at timestamptz not null default now()
);

alter table public.member_photos enable row level security;

create policy "Group members can see their group's photos"
  on public.member_photos for select to authenticated
  using (
    exists (
      select 1 from public.group_members m
      where m.id = member_id and public.is_group_member(m.group_id)
    )
  );

revoke all on public.member_photos from anon, authenticated;
grant select on public.member_photos to authenticated;
