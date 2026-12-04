-- Reels may be up to 5 minutes (300 seconds, 1 second allowed for rounding),
-- in any orientation (orientation was only ever checked in the Studio).
-- The daily Story loop still only picks Reels up to 3 minutes, so Stories
-- stay quick to tap through (private.fill_story_slot is unchanged).

create or replace function private.post_problems(p public.posts)
returns text[]
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_kind public.channel_kind;
  v_images int;
  v_videos int;
  v_missing_alt int;
  v_missing_file int;
  v_ratios int;
  v_bad_ratio int;
  v_video public.post_media%rowtype;
  problems text[] := '{}';
begin
  select c.kind into v_kind from public.channels c where c.id = p.channel_id;

  if p.format = 'clip' and v_kind <> 'curated' then
    problems := array_append(problems, 'Clips can only be posted to curated channels.');
  elsif p.format <> 'clip' and v_kind <> 'original' then
    problems := array_append(problems, 'Photos, carousels, cards and Reels can only be posted to Original channels.');
  end if;

  select
    count(*) filter (where m.kind = 'image'),
    count(*) filter (where m.kind = 'video'),
    count(*) filter (where m.kind = 'image' and coalesce(btrim(m.alt_text), '') = ''),
    count(*) filter (where m.kind = 'image' and m.storage_path is null),
    count(distinct round(m.height::numeric / nullif(m.width, 0), 2)) filter (where m.kind = 'image'),
    count(*) filter (
      where m.kind = 'image'
        and (m.width is null or m.height is null
             or round(m.height::numeric / nullif(m.width, 0), 2) not in (1.00, 1.25))
    )
  into v_images, v_videos, v_missing_alt, v_missing_file, v_ratios, v_bad_ratio
  from public.post_media m
  where m.post_id = p.id;

  if v_missing_alt > 0 then
    problems := array_append(problems, 'Every image needs alt text.');
  end if;
  if v_missing_file > 0 then
    problems := array_append(problems, 'An image has not finished uploading.');
  end if;
  if v_bad_ratio > 0 then
    problems := array_append(problems, 'Images must be cropped to 4:5 or 1:1.');
  end if;

  case p.format
    when 'photo' then
      if v_images <> 1 or v_videos <> 0 then
        problems := array_append(problems, 'A photo post needs exactly 1 image.');
      end if;
    when 'carousel' then
      if v_images < 2 or v_images > 10 or v_videos <> 0 then
        problems := array_append(problems, 'A carousel needs 2 to 10 images.');
      elsif v_ratios > 1 then
        problems := array_append(problems, 'All carousel images must use the same ratio.');
      end if;
    when 'card' then
      if v_images <> 1 or v_videos <> 0 then
        problems := array_append(problems, 'A card needs its rendered image.');
      end if;
      if p.card is null or jsonb_typeof(p.card) <> 'object' or coalesce(p.card ->> 'template', '') = '' then
        problems := array_append(problems, 'A card needs a template and its fields.');
      end if;
    when 'video' then
      if v_videos <> 1 or v_images <> 0 then
        problems := array_append(problems, 'A Reel needs exactly 1 video.');
      else
        select * into v_video from public.post_media m where m.post_id = p.id and m.kind = 'video';
        if v_video.status <> 'ready' then
          problems := array_append(problems, 'The video is still processing.');
        elsif v_video.duration_seconds is null or v_video.duration_seconds > 301 then
          problems := array_append(problems, 'Reels can be at most 5 minutes (300 seconds) long.');
        end if;
        if v_video.caption_track_id is null and not v_video.captions_not_needed then
          problems := array_append(problems, 'The Reel needs captions, or mark it as having no speech.');
        end if;
      end if;
    when 'clip' then
      if p.clip_platform is null or p.clip_url is null or p.clip_external_id is null then
        problems := array_append(problems, 'A clip needs a checked link.');
      end if;
      if v_images + v_videos > 0 then
        problems := array_append(problems, 'A clip cannot have uploaded media.');
      end if;
  end case;

  return problems;
end;
$$;

revoke all on function private.post_problems(public.posts) from public, anon, authenticated;
