-- Phase 3: follower counts on channels and indexes for the viewer app.

-- ---------------------------------------------------------------------------
-- channels.follower_count, kept current by a trigger on follows. Guests can
-- only read their own follows, so profiles need this public count.
-- ---------------------------------------------------------------------------
alter table public.channels
  add column follower_count integer not null default 0 check (follower_count >= 0);

create or replace function private.count_follows()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    update public.channels set follower_count = follower_count + 1 where id = new.channel_id;
  else
    update public.channels set follower_count = greatest(follower_count - 1, 0) where id = old.channel_id;
  end if;
  return null;
end;
$$;

create trigger count_follows after insert or delete on public.follows
  for each row execute function private.count_follows();

revoke all on function private.count_follows() from public, anon, authenticated;

-- Follower counts change on every follow; they are not content edits.
create or replace function private.content_changed(old_row jsonb, new_row jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select (old_row - array['like_count', 'share_count', 'view_count', 'suggest_count', 'follower_count', 'updated_at'])
      is distinct from
         (new_row - array['like_count', 'share_count', 'view_count', 'suggest_count', 'follower_count', 'updated_at']);
$$;

update public.channels c
set follower_count = (select count(*) from public.follows f where f.channel_id = c.id);

-- ---------------------------------------------------------------------------
-- Indexes for the feeds, profiles, the Stories row and Saved.
-- ---------------------------------------------------------------------------
create index posts_feed_idx on public.posts (publish_at desc)
  where status = 'published' and show_in_feed;

create index posts_channel_live_idx on public.posts (channel_id, publish_at desc)
  where status = 'published';

create index stories_day_idx on public.stories (story_date, channel_id, position)
  where removed_at is null;

create index saves_guest_recent_idx on public.saves (guest_id, created_at desc);
