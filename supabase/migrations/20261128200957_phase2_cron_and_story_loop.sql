-- Phase 2: Supabase Cron, the scheduled publisher and the daily Story loop.

create extension if not exists pg_cron;

-- ---------------------------------------------------------------------------
-- Publish scheduled posts whose time has passed. Each post is published on
-- its own, so one that fails its checks cannot hold up the others; a failed
-- post goes back to drafts and the reason is written to the audit log.
-- ---------------------------------------------------------------------------
create or replace function private.publish_due_posts()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
  v_count integer := 0;
begin
  for r in
    select p.id from public.posts p
    where p.status = 'scheduled' and p.publish_at <= now()
    order by p.publish_at
  loop
    begin
      update public.posts set status = 'published' where id = r.id and status = 'scheduled';
      v_count := v_count + 1;
    exception when others then
      update public.posts set status = 'draft' where id = r.id;
      insert into public.audit_log (actor, action, entity, entity_id, details)
      values (null, 'publish_failed', 'posts', r.id::text, jsonb_build_object('reason', sqlerrm));
    end;
  end loop;
  return v_count;
end;
$$;

-- ---------------------------------------------------------------------------
-- Story loop
-- ---------------------------------------------------------------------------

-- The media item a post shows as a Story (first image, or its video).
create or replace function private.story_media(p_post_id uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select m.id
  from public.post_media m
  where m.post_id = p_post_id
  order by m.position, m.created_at
  limit 1;
$$;

-- Fill one slot with the next eligible post by the loop order.
-- Returns the new Story's id, or null when nothing is eligible.
create or replace function private.fill_story_slot(
  p_channel_id uuid,
  p_day date,
  p_position integer
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_post_id uuid;
  v_story_id uuid;
  v_has_video boolean;
begin
  select exists (
    select 1 from public.stories s join public.posts p on p.id = s.post_id
    where s.channel_id = p_channel_id and s.story_date = p_day
      and s.removed_at is null and p.format = 'video'
  ) into v_has_video;

  select p.id into v_post_id
  from public.posts p
  left join lateral (
    select max(s.story_date) as last_used
    from public.stories s
    where s.post_id = p.id
  ) used on true
  where p.channel_id = p_channel_id
    and p.status = 'published'
    and p.publish_at <= now()
    and p.in_story_loop
    and p.format in ('photo', 'carousel', 'card', 'video')
    -- at most once in a day's lineup
    and not exists (
      select 1 from public.stories s
      where s.channel_id = p_channel_id and s.story_date = p_day
        and s.removed_at is null and s.post_id = p.id
    )
    and (
      p.format <> 'video'
      or (
        not v_has_video
        and exists (
          select 1 from public.post_media m
          where m.post_id = p.id and m.kind = 'video' and m.status = 'ready'
            and m.duration_seconds <= 60
        )
      )
    )
    and private.story_media(p.id) is not null
  order by used.last_used asc nulls first, p.publish_at asc, p.id
  limit 1;

  if v_post_id is null then
    return null;
  end if;

  insert into public.stories (channel_id, story_date, position, post_id, media_id, source)
  values (p_channel_id, p_day, p_position, v_post_id, private.story_media(v_post_id), 'loop')
  returning id into v_story_id;

  return v_story_id;
end;
$$;

-- Build lineups for today and the next two days (UTC). Fills only slots that
-- have never had a row, so emptied slots stay empty and reruns change nothing.
create or replace function private.build_story_lineups(p_channel_id uuid default null)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  c record;
  v_today date := (now() at time zone 'utc')::date;
  v_day date;
  v_position integer;
  v_added integer := 0;
begin
  for c in
    select ch.id, ch.stories_per_day
    from public.channels ch
    where ch.kind = 'original' and ch.status = 'active' and ch.stories_per_day > 0
      and (p_channel_id is null or ch.id = p_channel_id)
    order by ch.id
  loop
    perform pg_advisory_xact_lock(hashtext('story-loop:' || c.id::text));
    for v_day in select generate_series(v_today, v_today + 2, interval '1 day')::date loop
      for v_position in 1..c.stories_per_day loop
        if not exists (
          select 1 from public.stories s
          where s.channel_id = c.id and s.story_date = v_day and s.position = v_position
        ) then
          if private.fill_story_slot(c.id, v_day, v_position) is not null then
            v_added := v_added + 1;
          end if;
        end if;
      end loop;
    end loop;
  end loop;
  return v_added;
end;
$$;

-- When a channel's daily number changes: drop extra loop picks from today on
-- (editors' picks stay), then fill any new slots.
create or replace function private.on_stories_per_day_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.stories_per_day < old.stories_per_day then
    update public.stories s
    set removed_at = now()
    where s.channel_id = new.id
      and s.story_date >= (now() at time zone 'utc')::date
      and s.position > new.stories_per_day
      and s.source = 'loop'
      and s.removed_at is null;
  end if;
  perform private.build_story_lineups(new.id);
  return null;
end;
$$;

create trigger on_stories_per_day_change after update of stories_per_day on public.channels
  for each row when (old.stories_per_day is distinct from new.stories_per_day)
  execute function private.on_stories_per_day_change();

-- A newly published post can fill empty, never-used slots straight away.
create or replace function private.on_post_published()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.build_story_lineups(new.channel_id);
  return null;
end;
$$;

create trigger on_post_published after insert or update of status on public.posts
  for each row when (new.status = 'published')
  execute function private.on_post_published();

-- ---------------------------------------------------------------------------
-- Studio Story actions (membership-checked; public wrappers are invokers)
-- ---------------------------------------------------------------------------
create or replace function private.next_in_loop(p_story_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_story public.stories%rowtype;
begin
  select * into v_story from public.stories s where s.id = p_story_id;
  if not found or not private.is_channel_member(v_story.channel_id) then
    raise exception 'Story not found.' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtext('story-loop:' || v_story.channel_id::text));
  update public.stories set removed_at = now() where id = p_story_id and removed_at is null;
  return private.fill_story_slot(v_story.channel_id, v_story.story_date, v_story.position);
end;
$$;

create or replace function private.choose_story_post(
  p_channel_id uuid,
  p_story_date date,
  p_position integer,
  p_post_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_post public.posts%rowtype;
  v_story_id uuid;
begin
  if not private.is_channel_member(p_channel_id) then
    raise exception 'Channel not found.' using errcode = '42501';
  end if;
  if p_position not between 1 and 5 then
    raise exception 'Story positions run from 1 to 5.' using errcode = '22023';
  end if;
  select * into v_post from public.posts p where p.id = p_post_id;
  if not found or v_post.channel_id <> p_channel_id then
    raise exception 'That post is not in this channel.' using errcode = '22023';
  end if;
  if v_post.status <> 'published' or v_post.publish_at > now() then
    raise exception 'Only live posts can be Stories.' using errcode = '22023';
  end if;
  if v_post.format = 'clip' then
    raise exception 'Clips cannot be Stories.' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtext('story-loop:' || p_channel_id::text));

  if exists (
    select 1 from public.stories s
    where s.channel_id = p_channel_id and s.story_date = p_story_date
      and s.removed_at is null and s.post_id = p_post_id
      and s.position <> p_position
  ) then
    raise exception 'That post is already in this day''s Stories.' using errcode = '22023';
  end if;

  update public.stories set removed_at = now()
  where channel_id = p_channel_id and story_date = p_story_date
    and position = p_position and removed_at is null;

  insert into public.stories (channel_id, story_date, position, post_id, media_id, source)
  values (p_channel_id, p_story_date, p_position, p_post_id, private.story_media(p_post_id), 'editor')
  returning id into v_story_id;
  return v_story_id;
end;
$$;

create or replace function private.remove_story(p_story_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_channel_id uuid;
begin
  select s.channel_id into v_channel_id from public.stories s where s.id = p_story_id;
  if v_channel_id is null or not private.is_channel_member(v_channel_id) then
    raise exception 'Story not found.' using errcode = '42501';
  end if;
  update public.stories set removed_at = now() where id = p_story_id and removed_at is null;
end;
$$;

create or replace function public.next_in_loop(p_story_id uuid)
returns uuid
language sql
volatile
security invoker
set search_path = ''
as $$
  select private.next_in_loop(p_story_id);
$$;

create or replace function public.choose_story_post(
  p_channel_id uuid,
  p_story_date date,
  p_position integer,
  p_post_id uuid
)
returns uuid
language sql
volatile
security invoker
set search_path = ''
as $$
  select private.choose_story_post(p_channel_id, p_story_date, p_position, p_post_id);
$$;

create or replace function public.remove_story(p_story_id uuid)
returns void
language sql
volatile
security invoker
set search_path = ''
as $$
  select private.remove_story(p_story_id);
$$;

-- Privileges: the system jobs are callable by nobody through the API.
revoke all on function private.publish_due_posts() from public, anon, authenticated;
revoke all on function private.story_media(uuid) from public, anon, authenticated;
revoke all on function private.fill_story_slot(uuid, date, integer) from public, anon, authenticated;
revoke all on function private.build_story_lineups(uuid) from public, anon, authenticated;
revoke all on function private.on_stories_per_day_change() from public, anon, authenticated;
revoke all on function private.on_post_published() from public, anon, authenticated;

revoke all on function private.next_in_loop(uuid) from public, anon;
revoke all on function private.choose_story_post(uuid, date, integer, uuid) from public, anon;
revoke all on function private.remove_story(uuid) from public, anon;
grant execute on function private.next_in_loop(uuid) to authenticated;
grant execute on function private.choose_story_post(uuid, date, integer, uuid) to authenticated;
grant execute on function private.remove_story(uuid) to authenticated;

revoke all on function public.next_in_loop(uuid) from public, anon;
revoke all on function public.choose_story_post(uuid, date, integer, uuid) from public, anon;
revoke all on function public.remove_story(uuid) from public, anon;
grant execute on function public.next_in_loop(uuid) to authenticated;
grant execute on function public.choose_story_post(uuid, date, integer, uuid) to authenticated;
grant execute on function public.remove_story(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Scheduled jobs
-- ---------------------------------------------------------------------------
select cron.schedule('publish-due-posts', '* * * * *', $$select private.publish_due_posts()$$);
select cron.schedule('story-loop-daily', '5 0 * * *', $$select private.build_story_lineups()$$);
select cron.schedule(
  'cron-history-cleanup',
  '17 3 * * *',
  $$delete from cron.job_run_details where end_time < now() - interval '7 days'$$
);

-- Build lineups once now.
select private.build_story_lineups();
