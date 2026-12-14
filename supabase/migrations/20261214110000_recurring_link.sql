-- Link each expense to the repeat that created it (for the 🔁 badge + filter),
-- and make "Stop" a soft stop so stopped series keep their badge.

alter table public.expenses
  add column recurring_id uuid references public.recurring_expenses(id) on delete set null;

create index expenses_recurring_idx on public.expenses(recurring_id);

alter table public.recurring_expenses
  add column stopped_at timestamptz;

-- expenses are written through RPCs; let members tag an expense of their group
create or replace function public.set_expense_recurring(p_expense_id uuid, p_recurring_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.expenses e
     set recurring_id = p_recurring_id
   where e.id = p_expense_id
     and public.is_group_member(e.group_id)
     and exists (
       select 1 from public.recurring_expenses r
        where r.id = p_recurring_id and r.group_id = e.group_id
     );
end;
$$;

grant execute on function public.set_expense_recurring(uuid, uuid) to authenticated;
