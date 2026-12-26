-- Any member can delete an expense. It is only hidden, not erased: the person
-- who added it is told on their next visit and can put it back.

alter table public.expenses
  add column deleted_at timestamptz,
  add column deleted_by uuid references auth.users(id) on delete set null,
  -- null while the person who added it still has to be told
  add column deletion_seen_at timestamptz,
  -- it was the bought gift of its gift group (relinked when restored)
  add column deleted_from_gift boolean not null default false;

create index expenses_deletion_notice_idx on public.expenses (created_by)
  where deleted_at is not null and deletion_seen_at is null;

-- Deleted expenses are invisible to the app. Payers, shares and splits follow,
-- because their own policies look the expense up through this one.
drop policy "group members can view expenses" on public.expenses;
create policy "group members can view expenses"
  on public.expenses for select
  to authenticated
  using (deleted_at is null and public.is_group_member(group_id));

-- Deleting now only goes through delete_expense().
drop policy "creator or owner can delete expenses" on public.expenses;

create function public.delete_expense(p_expense_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_group uuid;
  v_gift boolean;
begin
  select group_id into v_group from public.expenses
  where id = p_expense_id and deleted_at is null
  for update;
  if v_group is null or not public.is_group_member(v_group) then
    raise exception 'expense not found';
  end if;

  -- a deleted gift purchase means the gift isn't bought any more
  update public.gift_plans set expense_id = null where expense_id = p_expense_id;
  v_gift := found;

  update public.expenses
     set deleted_at = now(),
         deleted_by = v_uid,
         deletion_seen_at = case when created_by = v_uid then now() end,
         deleted_from_gift = v_gift
   where id = p_expense_id;
end;
$$;

-- Put a deleted expense back: only the person who added it.
create function public.restore_expense(p_expense_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_expense public.expenses;
begin
  select * into v_expense from public.expenses
  where id = p_expense_id and deleted_at is not null
  for update;
  if v_expense.id is null
     or v_expense.created_by is distinct from (select auth.uid())
     or not public.is_group_member(v_expense.group_id) then
    raise exception 'expense not found';
  end if;
  if exists (select 1 from public.groups
             where id = v_expense.group_id and archived_at is not null) then
    raise exception 'this group is archived';
  end if;

  update public.expenses
     set deleted_at = null, deleted_by = null,
         deletion_seen_at = null, deleted_from_gift = false
   where id = p_expense_id;

  if v_expense.deleted_from_gift then
    -- unless the gift was bought again in the meantime
    update public.gift_plans set expense_id = p_expense_id
     where group_id = v_expense.group_id and expense_id is null;
    if found then
      perform public.gift_resplit(v_expense.group_id);
    end if;
  end if;
end;
$$;

-- Expenses I added that someone else deleted and I haven't been told about.
create function public.my_deleted_expenses()
returns table (
  id uuid, group_id uuid, group_name text, description text,
  total_amount bigint, currency text, deleted_by_name text
)
language sql
stable
security definer
set search_path = ''
as $$
  select e.id, e.group_id, g.name, e.description, e.total_amount, e.currency,
         (select m.display_name from public.group_members m
           where m.group_id = e.group_id and m.user_id = e.deleted_by limit 1)
  from public.expenses e
  join public.groups g on g.id = e.group_id and g.archived_at is null
  where e.created_by = (select auth.uid())
    and e.deleted_at is not null
    and e.deletion_seen_at is null
    and public.is_group_member(e.group_id)
  order by e.deleted_at desc;
$$;

create function public.ack_deleted_expenses(p_ids uuid[])
returns void
language sql
security definer
set search_path = ''
as $$
  update public.expenses set deletion_seen_at = now()
  where id = any(p_ids) and created_by = (select auth.uid())
    and deleted_at is not null and deletion_seen_at is null;
$$;

revoke execute on function public.delete_expense(uuid) from public, anon;
revoke execute on function public.restore_expense(uuid) from public, anon;
revoke execute on function public.my_deleted_expenses() from public, anon;
revoke execute on function public.ack_deleted_expenses(uuid[]) from public, anon;
grant execute on function public.delete_expense(uuid) to authenticated;
grant execute on function public.restore_expense(uuid) to authenticated;
grant execute on function public.my_deleted_expenses() to authenticated;
grant execute on function public.ack_deleted_expenses(uuid[]) to authenticated;

-- ---------------------------------------------------------------------------
-- Existing functions that bypass the policy above: skip deleted expenses.
-- Same bodies as before, plus the deleted_at checks.
-- ---------------------------------------------------------------------------
create or replace function public.group_net_balances(p_group_id uuid)
returns table (member_id uuid, net numeric)
language sql
stable
security definer
set search_path = ''
as $$
  select member_id, sum(x) as net
  from (
    select ep.member_id, ep.amount * coalesce(nullif(e.fx_rate_to_group_currency, 0), 1) as x
    from public.expense_payers ep
    join public.expenses e on e.id = ep.expense_id
    where e.group_id = p_group_id and e.deleted_at is null
    union all
    select ea.member_id, -ea.amount * coalesce(nullif(e.fx_rate_to_group_currency, 0), 1)
    from public.expense_allocations ea
    join public.expenses e on e.id = ea.expense_id
    where e.group_id = p_group_id and e.deleted_at is null
    union all
    select s.from_member, s.amount * coalesce(nullif(s.fx_rate_to_group_currency, 0), 1)
    from public.settlements s
    where s.group_id = p_group_id
    union all
    select s.to_member, -s.amount * coalesce(nullif(s.fx_rate_to_group_currency, 0), 1)
    from public.settlements s
    where s.group_id = p_group_id
  ) t
  group by member_id;
$$;

create or replace function public.update_expense_with_splits(
  p_expense_id uuid,
  p_description text,
  p_total_amount bigint,
  p_currency text,
  p_spent_at date,
  p_payers jsonb,
  p_components jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_group_id uuid;
  v_currency text;
begin
  select group_id into v_group_id
  from public.expenses where id = p_expense_id and deleted_at is null;
  if v_group_id is null then
    raise exception 'expense not found';
  end if;
  if not public.is_group_member(v_group_id) then
    raise exception 'only a member of this group can edit its expenses';
  end if;

  delete from public.expense_payers where expense_id = p_expense_id;
  delete from public.expense_allocations where expense_id = p_expense_id;
  delete from public.expense_split_components where expense_id = p_expense_id;

  select coalesce(nullif(trim(p_currency), ''), g.default_currency)
    into v_currency
  from public.groups g where g.id = v_group_id;

  update public.expenses
  set
    description = trim(p_description),
    total_amount = p_total_amount,
    currency = v_currency,
    spent_at = coalesce(p_spent_at, current_date),
    fx_rate_to_group_currency = 1
  where id = p_expense_id;

  perform public._populate_expense_splits(
    p_expense_id, v_group_id, p_total_amount, p_payers, p_components
  );
end;
$$;

create or replace function public.set_expense_category(
  p_expense_id uuid,
  p_category text
) returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_group uuid;
begin
  select group_id into v_group from public.expenses where id = p_expense_id and deleted_at is null;
  if v_group is null or not public.is_group_member(v_group) then
    raise exception 'not a member of this group';
  end if;
  update public.expenses set category = p_category where id = p_expense_id;
end;
$$;

create or replace function public.update_group(
  p_group_id uuid,
  p_name text,
  p_description text,
  p_default_currency text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_current_currency text;
  v_new_currency text;
  v_has_activity boolean;
begin
  if not public.is_group_owner(p_group_id) then
    raise exception 'only the group owner can edit the group';
  end if;

  if nullif(trim(p_name), '') is null then
    raise exception 'the group needs a name';
  end if;

  select default_currency into v_current_currency
  from public.groups where id = p_group_id;

  v_new_currency := coalesce(nullif(trim(p_default_currency), ''), v_current_currency);

  if v_new_currency is distinct from v_current_currency then
    select exists (select 1 from public.expenses
                   where group_id = p_group_id and deleted_at is null)
        or exists (select 1 from public.settlements where group_id = p_group_id)
      into v_has_activity;
    if v_has_activity then
      raise exception
        'the currency can only be changed while the group has no expenses or payments';
    end if;
    -- deleted ones get a fresh rate if they are ever put back
    update public.expenses set fx_rate_to_group_currency = 1
    where group_id = p_group_id;
  end if;

  update public.groups
  set
    name = trim(p_name),
    description = nullif(trim(coalesce(p_description, '')), ''),
    default_currency = v_new_currency
  where id = p_group_id;
end;
$$;
