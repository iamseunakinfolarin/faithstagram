-- Public bucket for channel avatars. Objects live at <channel_id>/<file>.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- The channel that an avatar path belongs to, or null for a malformed path.
create or replace function private.avatar_channel(object_name text)
returns uuid
language sql
immutable
set search_path = ''
as $$
  select case
    when split_part(object_name, '/', 1) ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      then split_part(object_name, '/', 1)::uuid
  end;
$$;

revoke all on function private.avatar_channel(text) from public;
grant execute on function private.avatar_channel(text) to authenticated;

-- Public URLs serve the files; listing is limited to the channel's staff.
create policy "Channel staff list avatars" on storage.objects
  for select to authenticated
  using (bucket_id = 'avatars' and private.is_channel_member(private.avatar_channel(name)));

create policy "Channel staff upload avatars" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'avatars' and private.is_channel_member(private.avatar_channel(name)));

create policy "Channel staff replace avatars" on storage.objects
  for update to authenticated
  using (bucket_id = 'avatars' and private.is_channel_member(private.avatar_channel(name)))
  with check (bucket_id = 'avatars' and private.is_channel_member(private.avatar_channel(name)));

create policy "Channel staff delete avatars" on storage.objects
  for delete to authenticated
  using (bucket_id = 'avatars' and private.is_channel_member(private.avatar_channel(name)));
