-- Recurring expenses (rent, subscriptions...).
-- A row is a template: the same arguments create_expense_with_splits takes,
-- plus a frequency and the next date an expense is due. When a group page is
-- opened, every template whose next_date has passed creates its expense(s)
-- and moves next_date forward.

create table public.recurring_expenses (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  description text not null,
  total_amount bigint not null check (total_amount > 0),
  currency text references public.currencies(code),
  category text,
  payers jsonb not null,
  components jsonb not null,
  frequency text not null check (frequency in ('weekly', 'monthly', 'yearly')),
  -- day of month the series started on, so a 31st doesn't drift to the 28th forever
  anchor_day int not null check (anchor_day between 1 and 31),
  next_date date not null,
  created_by uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now()
);

create index recurring_expenses_group_idx on public.recurring_expenses(group_id);

alter table public.recurring_expenses enable row level security;

create policy "group members can view recurring expenses"
  on public.recurring_expenses for select to authenticated
  using (public.is_group_member(group_id));

create policy "group members can add recurring expenses"
  on public.recurring_expenses for insert to authenticated
  with check (public.is_group_member(group_id));

create policy "group members can update recurring expenses"
  on public.recurring_expenses for update to authenticated
  using (public.is_group_member(group_id))
  with check (public.is_group_member(group_id));

create policy "group members can stop recurring expenses"
  on public.recurring_expenses for delete to authenticated
  using (public.is_group_member(group_id));
