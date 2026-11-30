-- More Stories per channel: up to 20 a day (was 5), and Original channels
-- default to 10 a day. The daily loop keeps cycling through each channel's
-- library, least recently used first, and starts again once all are used.
alter table public.channels drop constraint channels_stories_per_day_check;
alter table public.channels add constraint channels_stories_per_day_check
  check (stories_per_day between 0 and 20);

alter table public.stories drop constraint stories_position_check;
alter table public.stories add constraint stories_position_check
  check (position between 1 and 20);

create or replace function private.choose_story_post(p_channel_id uuid, p_story_date date, p_position integer, p_post_id uuid)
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
  if p_position not between 1 and 20 then
    raise exception 'Story positions run from 1 to 20.' using errcode = '22023';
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

-- Every Original channel moves to 10 a day. The stories_per_day trigger tops
-- up today and the next two days straight away (only empty slots are filled).
update public.channels set stories_per_day = 10
where kind = 'original' and stories_per_day <> 10;
