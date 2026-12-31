-- The server (service role) writes moderation results. The post guard looked
-- up staff membership before checking for the server, and the service role
-- could not use the private schema, so the write failed with 403. Check for
-- the server first, and let the service role use the private helpers.
grant usage on schema private to service_role;
grant execute on function private.is_platform_staff() to service_role;

create or replace function private.guard_community_post()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_staff boolean;
begin
  if current_user in ('service_role', 'postgres', 'supabase_admin') then
    return new;
  end if;
  v_staff := private.is_platform_staff();

  if tg_op = 'INSERT' then
    if (select count(*) from public.community_posts c
        where c.author_id = new.author_id and c.created_at > now() - interval '1 day') >= 20 then
      raise exception 'You can share up to 20 posts a day.' using errcode = '22023';
    end if;
    new.moderation_status := 'pending';
    new.moderation_note := null;
    new.moderation_labels := '{}';
    new.moderated_at := null;
    new.moderated_by := null;
    new.featured_at := null;
    return new;
  end if;

  if v_staff and new.author_id is distinct from (select auth.uid()) then
    new.body := old.body;
    new.photo_path := old.photo_path;
    new.photo_width := old.photo_width;
    new.photo_height := old.photo_height;
    new.photo_alt := old.photo_alt;
    new.category := old.category;
    new.audience := old.audience;
    new.author_id := old.author_id;
    new.moderated_by := (select auth.uid());
    new.moderated_at := now();
    return new;
  end if;

  new.author_id := old.author_id;
  new.moderation_labels := old.moderation_labels;
  new.moderated_by := old.moderated_by;
  new.featured_at := old.featured_at;
  if new.body is distinct from old.body or new.photo_path is distinct from old.photo_path then
    new.moderation_status := case when old.moderation_status = 'removed' then 'removed' else 'pending' end;
    new.moderation_note := case when old.moderation_status = 'removed' then old.moderation_note end;
    new.moderated_at := null;
    new.featured_at := null;
  else
    new.moderation_status := old.moderation_status;
    new.moderation_note := old.moderation_note;
    new.moderated_at := old.moderated_at;
  end if;
  return new;
end;
$$;
revoke all on function private.guard_community_post() from public, anon, authenticated;
