-- Lets the composer know whether to explain the under-18 prayer rule.
-- Answers only about the signed-in person; the date of birth stays private.
create or replace function private.am_i_under_18()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (select auth.uid()) is not null and private.is_minor((select auth.uid()));
$$;
revoke all on function private.am_i_under_18() from public, anon;
grant execute on function private.am_i_under_18() to authenticated;

create or replace function public.am_i_under_18()
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select private.am_i_under_18();
$$;
revoke all on function public.am_i_under_18() from public, anon;
grant execute on function public.am_i_under_18() to authenticated;
