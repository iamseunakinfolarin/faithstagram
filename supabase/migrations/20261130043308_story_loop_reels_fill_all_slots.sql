-- Story loop: Reels can fill every Story slot.
--
-- The loop used to allow at most one video Story per channel per day. Channels
-- whose posts are all Reels therefore showed 1 Story a day instead of
-- stories_per_day. Videos still have to be ready and 3 minutes or shorter.
create or replace function private.fill_story_slot(p_channel_id uuid, p_day date, p_position integer)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_post_id uuid;
  v_story_id uuid;
begin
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
    and not exists (
      select 1 from public.stories s
      where s.channel_id = p_channel_id and s.story_date = p_day
        and s.removed_at is null and s.post_id = p.id
    )
    and (
      p.format <> 'video'
      or exists (
        select 1 from public.post_media m
        where m.post_id = p.id and m.kind = 'video' and m.status = 'ready'
          and m.duration_seconds <= 181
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
