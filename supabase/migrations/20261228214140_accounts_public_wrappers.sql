-- Keep security definer code out of the exposed schema (01_schema test):
-- the four account functions move to `private`, and `public` gets thin
-- security invoker wrappers with the same names, as for the Story functions.

alter function public.create_profile(text, text, date) set schema private;
alter function public.review_ministry_request(uuid, boolean, text) set schema private;
alter function public.set_channel_verified(uuid, boolean) set schema private;
alter function public.delete_my_account() set schema private;

create or replace function public.create_profile(p_handle text, p_display_name text, p_born_on date)
returns public.profiles
language sql
volatile
security invoker
set search_path = ''
as $$
  select private.create_profile(p_handle, p_display_name, p_born_on);
$$;

create or replace function public.review_ministry_request(p_id uuid, p_approve boolean, p_note text default null)
returns public.ministry_requests
language sql
volatile
security invoker
set search_path = ''
as $$
  select private.review_ministry_request(p_id, p_approve, p_note);
$$;

create or replace function public.set_channel_verified(p_channel uuid, p_verified boolean)
returns void
language sql
volatile
security invoker
set search_path = ''
as $$
  select private.set_channel_verified(p_channel, p_verified);
$$;

create or replace function public.delete_my_account()
returns void
language sql
volatile
security invoker
set search_path = ''
as $$
  select private.delete_my_account();
$$;

revoke all on function public.create_profile(text, text, date) from public, anon;
revoke all on function public.review_ministry_request(uuid, boolean, text) from public, anon;
revoke all on function public.set_channel_verified(uuid, boolean) from public, anon;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.create_profile(text, text, date) to authenticated;
grant execute on function public.review_ministry_request(uuid, boolean, text) to authenticated;
grant execute on function public.set_channel_verified(uuid, boolean) to authenticated;
grant execute on function public.delete_my_account() to authenticated;
