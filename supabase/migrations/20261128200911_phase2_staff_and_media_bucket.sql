-- Phase 2: staff guards, staff listing for admins, and the media bucket.

-- ---------------------------------------------------------------------------
-- A workspace always keeps at least one admin.
-- ---------------------------------------------------------------------------
create or replace function private.keep_last_admin()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.role <> 'admin' or (tg_op = 'UPDATE' and new.role = 'admin') then
    return coalesce(new, old);
  end if;
  -- Allow cascades when the workspace or the user account itself is deleted.
  if not exists (select 1 from public.workspaces w where w.id = old.workspace_id)
     or not exists (select 1 from auth.users u where u.id = old.user_id) then
    return coalesce(new, old);
  end if;
  if not exists (
    select 1 from public.workspace_members m
    where m.workspace_id = old.workspace_id and m.role = 'admin' and m.user_id <> old.user_id
  ) then
    raise exception 'A workspace must keep at least one admin.' using errcode = '23514';
  end if;
  return coalesce(new, old);
end;
$$;

create trigger keep_last_admin before update of role or delete on public.workspace_members
  for each row execute function private.keep_last_admin();

revoke all on function private.keep_last_admin() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Staff list with emails, for admins of that workspace only.
-- ---------------------------------------------------------------------------
create or replace function private.workspace_staff(p_workspace_id uuid)
returns table (
  user_id uuid,
  email text,
  role public.member_role,
  added_at timestamptz,
  last_sign_in_at timestamptz,
  invite_pending boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.is_admin(p_workspace_id) then
    raise exception 'Only admins can manage staff.' using errcode = '42501';
  end if;
  return query
    select m.user_id, u.email::text, m.role, m.created_at, u.last_sign_in_at,
           (u.last_sign_in_at is null) as invite_pending
    from public.workspace_members m
    join auth.users u on u.id = m.user_id
    where m.workspace_id = p_workspace_id
    order by m.role, u.email;
end;
$$;

create or replace function public.workspace_staff(p_workspace_id uuid)
returns table (
  user_id uuid,
  email text,
  role public.member_role,
  added_at timestamptz,
  last_sign_in_at timestamptz,
  invite_pending boolean
)
language sql
stable
security invoker
set search_path = ''
as $$
  select * from private.workspace_staff(p_workspace_id);
$$;

revoke all on function private.workspace_staff(uuid) from public, anon;
grant execute on function private.workspace_staff(uuid) to authenticated;
revoke all on function public.workspace_staff(uuid) from public, anon;
grant execute on function public.workspace_staff(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- media bucket: {channel_id}/{post_id}/... ; staff of that channel write.
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('media', 'media', true, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'text/vtt'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

create policy "Channel staff list media" on storage.objects
  for select to authenticated
  using (bucket_id = 'media' and private.is_channel_member(private.avatar_channel(name)));

create policy "Channel staff upload media" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'media' and private.is_channel_member(private.avatar_channel(name)));

create policy "Channel staff replace media" on storage.objects
  for update to authenticated
  using (bucket_id = 'media' and private.is_channel_member(private.avatar_channel(name)))
  with check (bucket_id = 'media' and private.is_channel_member(private.avatar_channel(name)));

create policy "Channel staff delete media" on storage.objects
  for delete to authenticated
  using (bucket_id = 'media' and private.is_channel_member(private.avatar_channel(name)));
