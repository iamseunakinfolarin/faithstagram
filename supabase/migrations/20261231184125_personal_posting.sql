-- Personal posting (docs/product-plan.md, step 2).
--
-- People with a profile share text and an optional photo in one of eight
-- categories. Every post starts "pending" and is checked by AI on the server
-- (service role): "clear" posts reach others, "held" posts stay visible to
-- their author only (with a kind note), "removed" posts are hidden and wait
-- for Faithstagram staff. Authors can never set these values themselves.
-- Also: reactions (Amen, Inspired, Encouraged, Praying; no public counts),
-- reports, blocks, and following people.

create type public.post_category as enum (
  'what_i_learned', 'sermon_notes', 'act_of_kindness', 'testimony',
  'scripture', 'prayer', 'encouragement', 'personal_evangelism'
);
create type public.moderation_status as enum ('pending', 'clear', 'held', 'removed');
create type public.post_audience as enum ('everyone', 'followers');
create type public.reaction_kind as enum ('amen', 'inspired', 'encouraged', 'praying');

-- ---------------------------------------------------------------------------
-- Following people, and blocking
-- ---------------------------------------------------------------------------
create table public.person_follows (
  follower_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  followee_id uuid not null references public.profiles (user_id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, followee_id),
  check (follower_id <> followee_id)
);
create index person_follows_followee on public.person_follows (followee_id);

create table public.user_blocks (
  blocker_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  blocked_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);
create index user_blocks_blocked on public.user_blocks (blocked_id);

alter table public.person_follows enable row level security;
alter table public.user_blocks enable row level security;

create policy "People follow others as themselves" on public.person_follows
  for insert to authenticated with check (follower_id = (select auth.uid()));
create policy "People see their own follows and followers" on public.person_follows
  for select to authenticated using (follower_id = (select auth.uid()) or followee_id = (select auth.uid()));
create policy "People unfollow" on public.person_follows
  for delete to authenticated using (follower_id = (select auth.uid()));

create policy "People block as themselves" on public.user_blocks
  for insert to authenticated with check (blocker_id = (select auth.uid()));
create policy "People see who they blocked" on public.user_blocks
  for select to authenticated using (blocker_id = (select auth.uid()));
create policy "People unblock" on public.user_blocks
  for delete to authenticated using (blocker_id = (select auth.uid()));

-- Either person blocked the other.
create or replace function private.is_blocked_between(a uuid, b uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select a is not null and b is not null and exists (
    select 1 from public.user_blocks
    where (blocker_id = a and blocked_id = b) or (blocker_id = b and blocked_id = a)
  );
$$;
revoke all on function private.is_blocked_between(uuid, uuid) from public;
grant execute on function private.is_blocked_between(uuid, uuid) to anon, authenticated;

create or replace function private.follows_person(follower uuid, followee uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select follower is not null and exists (
    select 1 from public.person_follows where follower_id = follower and followee_id = followee
  );
$$;
revoke all on function private.follows_person(uuid, uuid) from public;
grant execute on function private.follows_person(uuid, uuid) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Personal posts
-- ---------------------------------------------------------------------------
create table public.community_posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null default auth.uid() references public.profiles (user_id) on delete cascade,
  category public.post_category not null,
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  photo_path text,
  photo_width int check (photo_width > 0),
  photo_height int check (photo_height > 0),
  photo_alt text check (char_length(photo_alt) <= 300),
  audience public.post_audience not null default 'everyone',
  moderation_status public.moderation_status not null default 'pending',
  moderation_note text check (char_length(moderation_note) <= 500),
  moderation_labels text[] not null default '{}',
  moderated_at timestamptz,
  moderated_by uuid references auth.users (id) on delete set null,
  featured_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint photo_complete check (
    (photo_path is null and photo_width is null and photo_height is null)
    or (photo_path is not null and photo_width is not null and photo_height is not null)
  )
);
comment on table public.community_posts is 'Personal posts. Moderation fields are set only by the server (service role) or Faithstagram staff.';

create index community_posts_feed on public.community_posts (moderation_status, created_at desc);
create index community_posts_category on public.community_posts (category, created_at desc) where moderation_status = 'clear';
create index community_posts_author on public.community_posts (author_id, created_at desc);
create index community_posts_featured on public.community_posts (featured_at desc) where featured_at is not null;

alter table public.community_posts enable row level security;

-- Who may see a post: its author, Faithstagram staff, and otherwise only
-- cleared posts, minus blocks, and followers-only posts for followers.
create or replace function private.can_see_community_post(p public.community_posts)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    p.author_id = (select auth.uid())
    or private.is_platform_staff()
    or (
      p.moderation_status = 'clear'
      and not private.is_blocked_between((select auth.uid()), p.author_id)
      and (p.audience = 'everyone' or private.follows_person((select auth.uid()), p.author_id))
    );
$$;
revoke all on function private.can_see_community_post(public.community_posts) from public;
grant execute on function private.can_see_community_post(public.community_posts) to anon, authenticated;

create policy "Visible posts" on public.community_posts
  for select to anon, authenticated using (private.can_see_community_post(community_posts));

create policy "People post as themselves" on public.community_posts
  for insert to authenticated
  with check (author_id = (select auth.uid()) and private.is_signed_in_staff_session());

create policy "Authors edit their posts; staff moderate" on public.community_posts
  for update to authenticated
  using ((author_id = (select auth.uid()) and private.is_signed_in_staff_session()) or private.is_platform_staff())
  with check ((author_id = (select auth.uid()) and private.is_signed_in_staff_session()) or private.is_platform_staff());

create policy "Authors and staff delete posts" on public.community_posts
  for delete to authenticated
  using (author_id = (select auth.uid()) or private.is_platform_staff());

-- Authors cannot set moderation values; changing the words or photo sends the
-- post back for checking. Runs as the caller (not security definer) so that
-- current_user tells the server's service role apart from people.
create or replace function private.guard_community_post()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_trusted boolean := current_user in ('service_role', 'postgres', 'supabase_admin');
  v_staff boolean := private.is_platform_staff();
begin
  if v_trusted then
    return new;
  end if;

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
    -- Staff moderating someone else's post may change moderation fields only.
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
    -- Edited: check again. A removed post stays removed until staff review it.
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

-- Under-18s' prayer posts stay with their followers. Security definer, so it
-- can read the private date of birth; named to run before guard_community_post.
create or replace function private.minor_prayer_audience()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.category = 'prayer' and private.is_minor(new.author_id) then
    new.audience := 'followers';
  end if;
  return new;
end;
$$;
revoke all on function private.minor_prayer_audience() from public, anon, authenticated;
create trigger a_minor_prayer_audience before insert or update on public.community_posts
  for each row execute function private.minor_prayer_audience();
create trigger guard_community_post before insert or update on public.community_posts
  for each row execute function private.guard_community_post();
create trigger set_updated_at before update on public.community_posts
  for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------------
-- Reactions (no public counts)
-- ---------------------------------------------------------------------------
create table public.community_reactions (
  post_id uuid not null references public.community_posts (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind public.reaction_kind not null,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id, kind)
);
create index community_reactions_user on public.community_reactions (user_id);
alter table public.community_reactions enable row level security;

create or replace function private.can_react(p_post uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.community_posts p
    where p.id = p_post and p.moderation_status = 'clear' and private.can_see_community_post(p)
  );
$$;
revoke all on function private.can_react(uuid) from public;
grant execute on function private.can_react(uuid) to authenticated;

create or replace function private.is_post_author(p_post uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.community_posts p where p.id = p_post and p.author_id = (select auth.uid()));
$$;
revoke all on function private.is_post_author(uuid) from public;
grant execute on function private.is_post_author(uuid) to authenticated;

create policy "People react to posts they can see" on public.community_reactions
  for insert to authenticated with check (user_id = (select auth.uid()) and private.can_react(post_id));
create policy "People see their reactions; authors see reactions to their posts" on public.community_reactions
  for select to authenticated using (user_id = (select auth.uid()) or private.is_post_author(post_id));
create policy "People remove their reactions" on public.community_reactions
  for delete to authenticated using (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- Reports. Three open reports hide a post until staff review it.
-- ---------------------------------------------------------------------------
create table public.community_reports (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.community_posts (id) on delete cascade,
  reporter_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  reason text not null check (reason in ('harmful', 'not_edifying', 'spam', 'impersonation', 'other')),
  details text check (char_length(details) <= 1000),
  status public.report_status not null default 'open',
  resolved_by uuid references auth.users (id) on delete set null,
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  unique (post_id, reporter_id)
);
create index community_reports_open on public.community_reports (status, created_at);
alter table public.community_reports enable row level security;

create policy "People report posts they can see" on public.community_reports
  for insert to authenticated
  with check (
    reporter_id = (select auth.uid()) and status = 'open' and resolved_by is null
    and exists (select 1 from public.community_posts p where p.id = post_id and private.can_see_community_post(p))
  );
create policy "Reporters and platform staff read reports" on public.community_reports
  for select to authenticated using (reporter_id = (select auth.uid()) or private.is_platform_staff());
create policy "Platform staff resolve reports" on public.community_reports
  for update to authenticated using (private.is_platform_staff()) with check (private.is_platform_staff());

create or replace function private.hide_much_reported()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select count(*) from public.community_reports r where r.post_id = new.post_id and r.status = 'open') >= 3 then
    update public.community_posts
    set moderation_status = 'held',
        moderation_note = 'Hidden while our team reviews reports about this post.'
    where id = new.post_id and moderation_status = 'clear';
  end if;
  return null;
end;
$$;
revoke all on function private.hide_much_reported() from public, anon, authenticated;
create trigger hide_much_reported after insert on public.community_reports
  for each row execute function private.hide_much_reported();
create trigger audit after update or delete on public.community_reports
  for each row execute function private.audit();
create trigger audit after update or delete on public.community_posts
  for each row execute function private.audit();

-- ---------------------------------------------------------------------------
-- Photos: community bucket, {user_id}/{file}. Written by the server on the
-- person's behalf after it strips location data and resizes.
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('community', 'community', true, 5242880, array['image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

create policy "People upload their own community photos" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'community'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and private.is_signed_in_staff_session()
  );
create policy "People delete their own community photos" on storage.objects
  for delete to authenticated
  using (bucket_id = 'community' and (storage.foldername(name))[1] = (select auth.uid())::text);
