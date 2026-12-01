-- "This group looks dead, archive it?" suggestion on the groups list.
-- Snooze state lives on the group (only the owner can archive, so only the
-- owner sees the suggestion). Counter resets implicitly when a new expense is
-- added after the last dismissal (handled in app code).
alter table public.groups
  add column archive_prompt_dismissed_at timestamptz,
  add column archive_prompt_dismissals int not null default 0;

create or replace function public.dismiss_archive_prompt(p_group_id uuid, p_reset boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_group_owner(p_group_id) then
    raise exception 'only the group owner can dismiss this';
  end if;
  update public.groups
     set archive_prompt_dismissed_at = now(),
         archive_prompt_dismissals = case when p_reset then 1 else archive_prompt_dismissals + 1 end
   where id = p_group_id;
end;
$$;

revoke execute on function public.dismiss_archive_prompt(uuid, boolean) from public, anon;
grant execute on function public.dismiss_archive_prompt(uuid, boolean) to authenticated;
