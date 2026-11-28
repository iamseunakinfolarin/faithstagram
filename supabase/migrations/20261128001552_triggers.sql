-- Counters, updated_at stamps and the audit trail, all kept by triggers.

-- Columns that change on their own (counters, stamps); ignored when deciding
-- whether a row's content changed.
create or replace function private.content_changed(old_row jsonb, new_row jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select (old_row - array['like_count', 'share_count', 'view_count', 'suggest_count', 'updated_at'])
      is distinct from
         (new_row - array['like_count', 'share_count', 'view_count', 'suggest_count', 'updated_at']);
$$;

create or replace function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if private.content_changed(to_jsonb(old), to_jsonb(new)) then
    new.updated_at := now();
  else
    new.updated_at := old.updated_at;
  end if;
  return new;
end;
$$;

create trigger set_updated_at before update on public.workspaces
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.channels
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.posts
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.candidates
  for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------------
-- Counters. SECURITY DEFINER because guests cannot update posts or stories.
-- ---------------------------------------------------------------------------
create or replace function private.count_likes()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    update public.posts set like_count = like_count + 1 where id = new.post_id;
  else
    update public.posts set like_count = greatest(like_count - 1, 0) where id = old.post_id;
  end if;
  return null;
end;
$$;

create or replace function private.count_shares()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    update public.posts set share_count = share_count + 1 where id = new.post_id;
  else
    update public.posts set share_count = greatest(share_count - 1, 0) where id = old.post_id;
  end if;
  return null;
end;
$$;

create or replace function private.count_story_views()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    update public.stories set view_count = view_count + 1 where id = new.story_id;
  else
    update public.stories set view_count = greatest(view_count - 1, 0) where id = old.story_id;
  end if;
  return null;
end;
$$;

create or replace function private.count_suggestions()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    update public.candidates set suggest_count = suggest_count + 1 where id = new.candidate_id;
  else
    update public.candidates set suggest_count = greatest(suggest_count - 1, 0) where id = old.candidate_id;
  end if;
  return null;
end;
$$;

create trigger count_likes after insert or delete on public.likes
  for each row execute function private.count_likes();
create trigger count_shares after insert or delete on public.shares
  for each row execute function private.count_shares();
create trigger count_story_views after insert or delete on public.story_views
  for each row execute function private.count_story_views();
create trigger count_suggestions after insert or delete on public.recommendations
  for each row execute function private.count_suggestions();

-- ---------------------------------------------------------------------------
-- Audit trail for Studio-side changes.
-- ---------------------------------------------------------------------------
create or replace function private.audit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old jsonb := case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end;
  v_new jsonb := case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end;
  v_row jsonb := coalesce(v_new, v_old);
  v_details jsonb;
begin
  if tg_op = 'UPDATE' then
    if not private.content_changed(v_old, v_new) then
      return null;
    end if;
    select coalesce(jsonb_object_agg(n.key, jsonb_build_object('from', v_old -> n.key, 'to', n.value)), '{}'::jsonb)
      into v_details
    from jsonb_each(v_new) n
    where n.key not in ('like_count', 'share_count', 'view_count', 'suggest_count', 'updated_at')
      and n.value is distinct from v_old -> n.key;
  else
    v_details := v_row;
  end if;

  insert into public.audit_log (actor, action, entity, entity_id, details)
  values (
    (select auth.uid()),
    lower(tg_op),
    tg_table_name,
    coalesce(v_row ->> 'id', concat_ws(':', v_row ->> 'workspace_id', v_row ->> 'user_id')),
    v_details
  );
  return null;
end;
$$;

create trigger audit after insert or update or delete on public.workspace_members
  for each row execute function private.audit();
create trigger audit after insert or update or delete on public.channels
  for each row execute function private.audit();
create trigger audit after insert or update or delete on public.posts
  for each row execute function private.audit();
create trigger audit after insert or update or delete on public.stories
  for each row execute function private.audit();
create trigger audit after update or delete on public.candidates
  for each row execute function private.audit();
create trigger audit after update on public.reports
  for each row execute function private.audit();

revoke all on all functions in schema private from public;
grant execute on function private.content_changed(jsonb, jsonb) to anon, authenticated;
