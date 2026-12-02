-- Gift flow: survey -> plan -> "I bought it" -> refunds.
-- Survey answers are private: the tables have RLS on and NO policies, so they
-- can only be read/written through the security-definer functions below,
-- which only ever return totals (never someone else's budget).

alter table public.groups add column is_gift boolean not null default false;
update public.groups set is_gift = true where parent_group_id is not null;

-- One answer per member. budget null = "I'm out".
create table public.gift_responses (
  member_id uuid primary key references public.group_members (id) on delete cascade,
  group_id uuid not null references public.groups (id) on delete cascade,
  budget bigint check (budget is null or budget > 0),
  can_advance boolean not null default false,
  answered_at timestamptz not null default now()
);
create index gift_responses_group_idx on public.gift_responses (group_id);
alter table public.gift_responses enable row level security;

create table public.gift_plans (
  group_id uuid primary key references public.groups (id) on delete cascade,
  per_person bigint not null check (per_person > 0),
  payer_member uuid not null references public.group_members (id),
  expense_id uuid references public.expenses (id) on delete set null,
  confirmed_at timestamptz not null default now()
);
alter table public.gift_plans enable row level security;

-- ---------------------------------------------------------------------------
-- helpers
-- ---------------------------------------------------------------------------
create function public.gift_my_member(p_group_id uuid)
returns uuid
language sql
security definer
set search_path = ''
stable
as $$
  select id from public.group_members
  where group_id = p_group_id and user_id = (select auth.uid()) and status = 'active';
$$;

-- Re-split the bought gift equally between everyone currently in.
create function public.gift_resplit(p_group_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_expense uuid;
  v_total bigint;
  v_n int;
  v_component uuid;
begin
  select expense_id into v_expense from public.gift_plans where group_id = p_group_id;
  if v_expense is null then return; end if;
  select total_amount into v_total from public.expenses where id = v_expense;
  if v_total is null then return; end if;

  select count(*) into v_n from public.gift_responses r
  join public.group_members m on m.id = r.member_id and m.status = 'active'
  where r.group_id = p_group_id and r.budget is not null;
  if v_n = 0 then return; end if;

  delete from public.expense_allocations where expense_id = v_expense;
  delete from public.expense_split_components where expense_id = v_expense;

  -- equal shares; leftover cents go to the first people
  insert into public.expense_allocations (expense_id, member_id, amount)
  select v_expense, member_id,
         v_total / v_n + case when rn <= v_total % v_n then 1 else 0 end
  from (
    select r.member_id, row_number() over (order by r.answered_at, r.member_id) rn
    from public.gift_responses r
    join public.group_members m on m.id = r.member_id and m.status = 'active'
    where r.group_id = p_group_id and r.budget is not null
  ) x;

  insert into public.expense_split_components (expense_id, method, basis, seq)
  values (v_expense, 'equal', 'remainder', 0)
  returning id into v_component;

  insert into public.expense_split_entries (component_id, member_id)
  select v_component, member_id from public.expense_allocations
  where expense_id = v_expense;

  update public.expenses set updated_at = now() where id = v_expense;
end;
$$;

-- ---------------------------------------------------------------------------
-- read: everything the gift screen needs, anonymised
-- ---------------------------------------------------------------------------
create function public.gift_state(p_group_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
stable
as $$
declare
  v_me uuid := public.gift_my_member(p_group_id);
  v_res jsonb;
begin
  if v_me is null then
    raise exception 'not a member of this group';
  end if;

  select jsonb_build_object(
    'me', v_me,
    'my_answer', (
      select jsonb_build_object('budget', budget, 'can_advance', can_advance)
      from public.gift_responses where member_id = v_me
    ),
    'members', (select count(*) from public.group_members
                where group_id = p_group_id and status = 'active'),
    'answered', (select count(*) from public.gift_responses where group_id = p_group_id),
    -- the lowest budget among people who are in = what fits everyone
    'min_budget', (select min(budget) from public.gift_responses
                   where group_id = p_group_id and budget is not null),
    'contributors', coalesce((
      select jsonb_agg(r.member_id order by r.answered_at)
      from public.gift_responses r where r.group_id = p_group_id and r.budget is not null
    ), '[]'::jsonb),
    'volunteers', coalesce((
      select jsonb_agg(r.member_id order by r.answered_at)
      from public.gift_responses r
      where r.group_id = p_group_id and r.budget is not null and r.can_advance
    ), '[]'::jsonb),
    'pending', coalesce((
      select jsonb_agg(m.id order by m.joined_at)
      from public.group_members m
      where m.group_id = p_group_id and m.status = 'active'
        and not exists (select 1 from public.gift_responses r where r.member_id = m.id)
    ), '[]'::jsonb),
    'plan', (
      select jsonb_build_object(
        'per_person', per_person, 'payer', payer_member,
        'expense_id', expense_id,
        'total', (select total_amount from public.expenses where id = expense_id))
      from public.gift_plans where group_id = p_group_id
    )
  ) into v_res;
  return v_res;
end;
$$;

-- For the home page: one row per gift group I'm in, with what's waiting on me.
create function public.my_gift_todos()
returns table (group_id uuid, answered boolean, has_plan boolean, bought boolean, is_payer boolean)
language sql
security definer
set search_path = ''
stable
as $$
  select g.id,
         r.member_id is not null,
         p.group_id is not null,
         p.expense_id is not null,
         p.payer_member = m.id
  from public.groups g
  join public.group_members m
    on m.group_id = g.id and m.user_id = (select auth.uid()) and m.status = 'active'
  left join public.gift_responses r on r.member_id = m.id
  left join public.gift_plans p on p.group_id = g.id
  where g.is_gift and g.archived_at is null;
$$;

-- ---------------------------------------------------------------------------
-- writes
-- ---------------------------------------------------------------------------
-- Answer (or change) the survey. Also how late people join: after the gift
-- was bought, saying yes re-splits it so everyone's balance updates.
create function public.gift_answer(p_group_id uuid, p_budget bigint, p_can_advance boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := public.gift_my_member(p_group_id);
  v_plan public.gift_plans;
  v_was_in boolean;
begin
  if v_me is null then raise exception 'not a member of this group'; end if;
  if p_budget is not null and p_budget <= 0 then raise exception 'amount must be positive'; end if;

  select * into v_plan from public.gift_plans where group_id = p_group_id;
  select budget is not null into v_was_in from public.gift_responses where member_id = v_me;

  if v_plan.expense_id is not null and coalesce(v_was_in, false) and p_budget is null then
    raise exception 'the gift is already bought, you can no longer drop out';
  end if;
  if v_plan.payer_member = v_me and p_budget is null then
    raise exception 'the person paying upfront cannot drop out';
  end if;

  insert into public.gift_responses (member_id, group_id, budget, can_advance)
  values (v_me, p_group_id, p_budget, coalesce(p_can_advance, false))
  on conflict (member_id) do update
    set budget = excluded.budget, can_advance = excluded.can_advance;

  if v_plan.expense_id is not null then
    perform public.gift_resplit(p_group_id);
  end if;
end;
$$;

-- Lock the plan. Anyone can do it, so nobody waits for an "organiser".
create function public.gift_confirm_plan(p_group_id uuid, p_per_person bigint, p_payer uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if public.gift_my_member(p_group_id) is null then
    raise exception 'not a member of this group';
  end if;
  if p_per_person is null or p_per_person <= 0 then
    raise exception 'amount must be positive';
  end if;
  if not exists (select 1 from public.group_members
                 where id = p_payer and group_id = p_group_id and status = 'active') then
    raise exception 'unknown member';
  end if;
  if exists (select 1 from public.gift_plans where group_id = p_group_id and expense_id is not null) then
    raise exception 'the gift is already bought';
  end if;

  -- the payer is in by definition
  insert into public.gift_responses (member_id, group_id, budget, can_advance)
  values (p_payer, p_group_id, p_per_person, true)
  on conflict (member_id) do update
    set budget = coalesce(public.gift_responses.budget, excluded.budget), can_advance = true;

  insert into public.gift_plans (group_id, per_person, payer_member)
  values (p_group_id, p_per_person, p_payer)
  on conflict (group_id) do update
    set per_person = excluded.per_person, payer_member = excluded.payer_member,
        confirmed_at = now();
end;
$$;

-- The payer says "I bought it": one expense, split between everyone who's in.
create function public.gift_mark_bought(p_group_id uuid, p_amount bigint)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_plan public.gift_plans;
  v_group public.groups;
  v_expense uuid;
begin
  select * into v_plan from public.gift_plans where group_id = p_group_id;
  if v_plan.group_id is null then raise exception 'no plan yet'; end if;
  if v_plan.payer_member <> public.gift_my_member(p_group_id) then
    raise exception 'only the person paying can do this';
  end if;
  if v_plan.expense_id is not null then raise exception 'already bought'; end if;
  if p_amount is null or p_amount <= 0 then raise exception 'amount must be positive'; end if;

  select * into v_group from public.groups where id = p_group_id;

  insert into public.expenses (group_id, description, total_amount, currency, created_by)
  values (p_group_id, left(v_group.name, 200), p_amount, v_group.default_currency,
          (select auth.uid()))
  returning id into v_expense;

  insert into public.expense_payers (expense_id, member_id, amount)
  values (v_expense, v_plan.payer_member, p_amount);

  update public.gift_plans set expense_id = v_expense where group_id = p_group_id;
  perform public.gift_resplit(p_group_id);
  return v_expense;
end;
$$;

-- create_subgroup now marks the new group as a gift group
create or replace function public.create_subgroup(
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

  insert into public.groups (name, default_currency, created_by, parent_group_id, is_gift)
  values (trim(p_name), v_currency, v_uid, p_parent_id, true)
  returning id into v_group_id;

  insert into public.group_members
    (group_id, user_id, display_name, role, status, no_alcohol)
  values
    (v_group_id, v_uid, v_me.display_name, 'owner', 'active', v_me.no_alcohol);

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

revoke execute on function public.gift_my_member(uuid) from public, anon;
revoke execute on function public.gift_resplit(uuid) from public, anon, authenticated;
revoke execute on function public.gift_state(uuid) from public, anon;
revoke execute on function public.my_gift_todos() from public, anon;
revoke execute on function public.gift_answer(uuid, bigint, boolean) from public, anon;
revoke execute on function public.gift_confirm_plan(uuid, bigint, uuid) from public, anon;
revoke execute on function public.gift_mark_bought(uuid, bigint) from public, anon;
grant execute on function public.gift_my_member(uuid) to authenticated;
grant execute on function public.gift_state(uuid) to authenticated;
grant execute on function public.my_gift_todos() to authenticated;
grant execute on function public.gift_answer(uuid, bigint, boolean) to authenticated;
grant execute on function public.gift_confirm_plan(uuid, bigint, uuid) to authenticated;
grant execute on function public.gift_mark_bought(uuid, bigint) to authenticated;
