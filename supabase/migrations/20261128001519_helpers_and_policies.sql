-- Private helper functions and row-level security policies.
--
-- Helpers live in the unexposed `private` schema. They are SECURITY DEFINER so
-- that policies can look up membership without recursing through RLS, and each
-- one decides from (select auth.uid()) and the signed JWT only, never from
-- user_metadata. Staff checks also require a non-anonymous session, so a guest
-- (anonymous sign-in) can never act as staff.

grant usage on schema private to anon, authenticated;

-- True when the current session is a real (non-anonymous) signed-in user.
create or replace function private.is_signed_in_staff_session()
returns boolean
language sql
stable
set search_path = ''
as $$
  select (select auth.uid()) is not null
     and coalesce(((select auth.jwt()) ->> 'is_anonymous')::boolean, false) = false;
$$;

-- Member (admin or editor) of the given workspace.
create or replace function private.is_member(ws uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_signed_in_staff_session() and exists (
    select 1 from public.workspace_members m
    where m.workspace_id = ws and m.user_id = (select auth.uid())
  );
$$;

-- Admin of the given workspace.
create or replace function private.is_admin(ws uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_signed_in_staff_session() and exists (
    select 1 from public.workspace_members m
    where m.workspace_id = ws and m.user_id = (select auth.uid()) and m.role = 'admin'
  );
$$;

-- Member of any workspace.
create or replace function private.is_staff()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_signed_in_staff_session() and exists (
    select 1 from public.workspace_members m where m.user_id = (select auth.uid())
  );
$$;

-- Admin of any workspace.
create or replace function private.is_any_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_signed_in_staff_session() and exists (
    select 1 from public.workspace_members m
    where m.user_id = (select auth.uid()) and m.role = 'admin'
  );
$$;

-- Member (editor or admin) of the workspace that owns the channel.
create or replace function private.is_channel_member(channel uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_signed_in_staff_session() and exists (
    select 1
    from public.channels c
    join public.workspace_members m on m.workspace_id = c.workspace_id
    where c.id = channel and m.user_id = (select auth.uid())
  );
$$;

-- Member of the workspace that owns the post's channel.
create or replace function private.is_post_member(post uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_signed_in_staff_session() and exists (
    select 1
    from public.posts p
    join public.channels c on c.id = p.channel_id
    join public.workspace_members m on m.workspace_id = c.workspace_id
    where p.id = post and m.user_id = (select auth.uid())
  );
$$;

-- A post anyone may read: published, publish time passed, channel active.
create or replace function private.is_public_post(post uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.posts p
    join public.channels c on c.id = p.channel_id
    where p.id = post
      and p.status = 'published'
      and p.publish_at <= now()
      and c.status = 'active'
  );
$$;

create or replace function private.can_read_post(post uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_public_post(post) or private.is_post_member(post);
$$;

-- A story anyone may read: not removed, and its post is publicly readable.
create or replace function private.is_public_story(story uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.stories s
    where s.id = story and s.removed_at is null and private.is_public_post(s.post_id)
  );
$$;

create or replace function private.is_active_channel(channel uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.channels c where c.id = channel and c.status = 'active');
$$;

revoke all on all functions in schema private from public;
grant execute on all functions in schema private to anon, authenticated;

-- ---------------------------------------------------------------------------
-- workspaces / workspace_members
-- ---------------------------------------------------------------------------
create policy "Members read their workspace" on public.workspaces
  for select to authenticated
  using (private.is_member(id));

create policy "Admins update their workspace" on public.workspaces
  for update to authenticated
  using (private.is_admin(id))
  with check (private.is_admin(id));

create policy "Members read their workspace's staff" on public.workspace_members
  for select to authenticated
  using (private.is_member(workspace_id));

create policy "Admins add members" on public.workspace_members
  for insert to authenticated
  with check (private.is_admin(workspace_id));

create policy "Admins change members" on public.workspace_members
  for update to authenticated
  using (private.is_admin(workspace_id))
  with check (private.is_admin(workspace_id));

create policy "Admins remove members" on public.workspace_members
  for delete to authenticated
  using (private.is_admin(workspace_id));

-- ---------------------------------------------------------------------------
-- channels
-- ---------------------------------------------------------------------------
create policy "Anyone reads active channels; members read all of theirs" on public.channels
  for select to anon, authenticated
  using (status = 'active' or private.is_member(workspace_id));

create policy "Members create channels" on public.channels
  for insert to authenticated
  with check (private.is_member(workspace_id));

create policy "Members edit channels" on public.channels
  for update to authenticated
  using (private.is_member(workspace_id))
  with check (private.is_member(workspace_id));

create policy "Admins delete channels" on public.channels
  for delete to authenticated
  using (private.is_admin(workspace_id));

-- ---------------------------------------------------------------------------
-- posts / post_media / post_topics
-- ---------------------------------------------------------------------------
create policy "Anyone reads live posts; members read all of theirs" on public.posts
  for select to anon, authenticated
  using (
    (status = 'published' and publish_at <= now() and private.is_active_channel(channel_id))
    or private.is_channel_member(channel_id)
  );

create policy "Members create posts" on public.posts
  for insert to authenticated
  with check (private.is_channel_member(channel_id));

create policy "Members edit posts" on public.posts
  for update to authenticated
  using (private.is_channel_member(channel_id))
  with check (private.is_channel_member(channel_id));

create policy "Members delete posts" on public.posts
  for delete to authenticated
  using (private.is_channel_member(channel_id));

create policy "Anyone reads media of readable posts" on public.post_media
  for select to anon, authenticated
  using (private.can_read_post(post_id));

create policy "Members add media" on public.post_media
  for insert to authenticated
  with check (private.is_post_member(post_id));

create policy "Members edit media" on public.post_media
  for update to authenticated
  using (private.is_post_member(post_id))
  with check (private.is_post_member(post_id));

create policy "Members delete media" on public.post_media
  for delete to authenticated
  using (private.is_post_member(post_id));

create policy "Anyone reads topics of readable posts" on public.post_topics
  for select to anon, authenticated
  using (private.can_read_post(post_id));

create policy "Members tag posts" on public.post_topics
  for insert to authenticated
  with check (private.is_post_member(post_id));

create policy "Members untag posts" on public.post_topics
  for delete to authenticated
  using (private.is_post_member(post_id));

-- ---------------------------------------------------------------------------
-- stories
-- ---------------------------------------------------------------------------
create policy "Anyone reads live stories; members read all of theirs" on public.stories
  for select to anon, authenticated
  using (
    (removed_at is null and private.is_public_post(post_id))
    or private.is_channel_member(channel_id)
  );

create policy "Members create stories" on public.stories
  for insert to authenticated
  with check (private.is_channel_member(channel_id));

create policy "Members edit stories" on public.stories
  for update to authenticated
  using (private.is_channel_member(channel_id))
  with check (private.is_channel_member(channel_id));

create policy "Members delete stories" on public.stories
  for delete to authenticated
  using (private.is_channel_member(channel_id));

-- ---------------------------------------------------------------------------
-- topics / scripture (public reference data)
-- ---------------------------------------------------------------------------
create policy "Anyone reads topics" on public.topics
  for select to anon, authenticated
  using (true);

create policy "Staff create topics" on public.topics
  for insert to authenticated
  with check (private.is_staff());

create policy "Staff edit topics" on public.topics
  for update to authenticated
  using (private.is_staff())
  with check (private.is_staff());

create policy "Admins delete topics" on public.topics
  for delete to authenticated
  using (private.is_any_admin());

-- Scripture is loaded by the seed script with the secret key; nobody writes it
-- through the API.
create policy "Anyone reads Scripture" on public.scripture
  for select to anon, authenticated
  using (true);

-- ---------------------------------------------------------------------------
-- Guest engagement: each guest sees and changes only their own rows.
-- Guests are Supabase anonymous sign-ins (role authenticated, is_anonymous
-- true); staff may also like or follow, so these do not exclude them.
-- ---------------------------------------------------------------------------
create policy "Guests read their likes" on public.likes
  for select to authenticated
  using (guest_id = (select auth.uid()));

create policy "Guests like readable posts" on public.likes
  for insert to authenticated
  with check (guest_id = (select auth.uid()) and private.can_read_post(post_id));

create policy "Guests remove their likes" on public.likes
  for delete to authenticated
  using (guest_id = (select auth.uid()));

create policy "Guests read their saves" on public.saves
  for select to authenticated
  using (guest_id = (select auth.uid()));

create policy "Guests save readable posts" on public.saves
  for insert to authenticated
  with check (guest_id = (select auth.uid()) and private.can_read_post(post_id));

create policy "Guests remove their saves" on public.saves
  for delete to authenticated
  using (guest_id = (select auth.uid()));

create policy "Guests read their shares" on public.shares
  for select to authenticated
  using (guest_id = (select auth.uid()));

create policy "Guests share readable posts" on public.shares
  for insert to authenticated
  with check (guest_id = (select auth.uid()) and private.can_read_post(post_id));

create policy "Guests remove their shares" on public.shares
  for delete to authenticated
  using (guest_id = (select auth.uid()));

create policy "Guests read their follows" on public.follows
  for select to authenticated
  using (guest_id = (select auth.uid()));

create policy "Guests follow active channels" on public.follows
  for insert to authenticated
  with check (guest_id = (select auth.uid()) and private.is_active_channel(channel_id));

create policy "Guests unfollow" on public.follows
  for delete to authenticated
  using (guest_id = (select auth.uid()));

create policy "Guests read their story views" on public.story_views
  for select to authenticated
  using (guest_id = (select auth.uid()));

create policy "Guests record views of live stories" on public.story_views
  for insert to authenticated
  with check (guest_id = (select auth.uid()) and private.is_public_story(story_id));

create policy "Guests remove their story views" on public.story_views
  for delete to authenticated
  using (guest_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- Suggestions: guests add them through public.suggest_clip(); they can read
-- only their own recommendations and never the shared candidates table.
-- ---------------------------------------------------------------------------
create policy "Staff read candidates" on public.candidates
  for select to authenticated
  using (private.is_staff());

create policy "Staff resolve candidates" on public.candidates
  for update to authenticated
  using (private.is_staff())
  with check (private.is_staff());

create policy "Staff delete candidates" on public.candidates
  for delete to authenticated
  using (private.is_staff());

create policy "Guests read their suggestions; staff read all" on public.recommendations
  for select to authenticated
  using (guest_id = (select auth.uid()) or private.is_staff());

create policy "Guests withdraw their suggestions" on public.recommendations
  for delete to authenticated
  using (guest_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- Reports
-- ---------------------------------------------------------------------------
create policy "Guests report readable posts" on public.reports
  for insert to authenticated
  with check (
    reporter_id = (select auth.uid())
    and status = 'open'
    and resolved_by is null
    and private.can_read_post(post_id)
  );

create policy "Reporters and the post's staff read reports" on public.reports
  for select to authenticated
  using (reporter_id = (select auth.uid()) or private.is_post_member(post_id));

create policy "The post's staff resolve reports" on public.reports
  for update to authenticated
  using (private.is_post_member(post_id))
  with check (private.is_post_member(post_id));

-- ---------------------------------------------------------------------------
-- Audit log: written only by triggers; readable by admins.
-- ---------------------------------------------------------------------------
create policy "Admins read the audit log" on public.audit_log
  for select to authenticated
  using (private.is_any_admin());

-- ---------------------------------------------------------------------------
-- Suggest a clip (guest-facing RPC)
-- ---------------------------------------------------------------------------
create or replace function private.suggest_clip(
  p_platform public.clip_platform,
  p_url text,
  p_external_id text,
  p_note text,
  p_topic_id uuid
)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_candidate uuid;
  v_recommendation uuid;
begin
  if v_uid is null then
    raise exception 'sign in required' using errcode = '42501';
  end if;
  if p_url is null or p_url !~* '^https://' or char_length(p_url) > 2048 then
    raise exception 'a valid https url is required' using errcode = '22023';
  end if;
  if p_external_id is null or char_length(btrim(p_external_id)) = 0 then
    raise exception 'external_id is required' using errcode = '22023';
  end if;

  insert into public.candidates (platform, url, external_id)
  values (p_platform, p_url, btrim(p_external_id))
  on conflict (platform, external_id) do nothing;

  select c.id into v_candidate
  from public.candidates c
  where c.platform = p_platform and c.external_id = btrim(p_external_id);

  insert into public.recommendations (candidate_id, guest_id, note, topic_id)
  values (v_candidate, v_uid, nullif(btrim(p_note), ''), p_topic_id)
  on conflict (guest_id, candidate_id)
    do update set note = excluded.note, topic_id = excluded.topic_id
  returning id into v_recommendation;

  return v_recommendation;
end;
$$;

revoke all on function private.suggest_clip(public.clip_platform, text, text, text, uuid) from public, anon;
grant execute on function private.suggest_clip(public.clip_platform, text, text, text, uuid) to authenticated;

create or replace function public.suggest_clip(
  p_platform public.clip_platform,
  p_url text,
  p_external_id text,
  p_note text default null,
  p_topic_id uuid default null
)
returns uuid
language sql
volatile
security invoker
set search_path = ''
as $$
  select private.suggest_clip(p_platform, p_url, p_external_id, p_note, p_topic_id);
$$;

revoke all on function public.suggest_clip(public.clip_platform, text, text, text, uuid) from public, anon;
grant execute on function public.suggest_clip(public.clip_platform, text, text, text, uuid) to authenticated;
