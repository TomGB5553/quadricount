-- Gift sub-groups: a new group made from some members of an existing group,
-- e.g. to buy a present for someone without them seeing the expense.
-- Privacy comes for free: people not copied in are not members, so the
-- existing RLS already hides the sub-group from them.

alter table public.groups
  add column parent_group_id uuid references public.groups (id) on delete set null;

-- Create a sub-group of p_parent_id holding the caller plus every active
-- parent member NOT listed in p_excluded_member_ids (the gift recipients).
-- Names, accounts and the no-alcohol flag are copied; the caller is owner.
create function public.create_subgroup(
  p_parent_id uuid,
  p_name text,
  p_excluded_member_ids uuid[]
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_me public.group_members;
  v_currency text;
  v_group_id uuid;
begin
  if v_uid is null then
    raise exception 'not authenticated';
  end if;

  select * into v_me
  from public.group_members
  where group_id = p_parent_id and user_id = v_uid and status = 'active';
  if v_me.id is null then
    raise exception 'you must be a member of this group';
  end if;

  if v_me.id = any (coalesce(p_excluded_member_ids, '{}')) then
    raise exception 'you cannot exclude yourself';
  end if;

  if not exists (
    select 1 from public.group_members
    where group_id = p_parent_id and status = 'active' and id <> v_me.id
      and not (id = any (coalesce(p_excluded_member_ids, '{}')))
  ) then
    raise exception 'a sub-group needs at least one other member';
  end if;

  select default_currency into v_currency
  from public.groups where id = p_parent_id;

  insert into public.groups (name, default_currency, created_by, parent_group_id)
  values (trim(p_name), v_currency, v_uid, p_parent_id)
  returning id into v_group_id;

  -- the caller first (owner), keeping their per-group name
  insert into public.group_members
    (group_id, user_id, display_name, role, status, no_alcohol)
  values
    (v_group_id, v_uid, v_me.display_name, 'owner', 'active', v_me.no_alcohol);

  -- everyone else who stays in
  insert into public.group_members
    (group_id, user_id, display_name, role, status, no_alcohol)
  select v_group_id, m.user_id, m.display_name, 'member', 'active', m.no_alcohol
  from public.group_members m
  where m.group_id = p_parent_id
    and m.status = 'active'
    and m.id <> v_me.id
    and not (m.id = any (coalesce(p_excluded_member_ids, '{}')))
  order by m.joined_at;

  return v_group_id;
end;
$$;

revoke execute on function public.create_subgroup(uuid, text, uuid[]) from public, anon;
grant execute on function public.create_subgroup(uuid, text, uuid[]) to authenticated;
