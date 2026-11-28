-- Phase 2: media columns and the rules a post must meet before it goes live.

-- New functions in private are not executable by everyone by default; each
-- one is granted explicitly to the roles that need it.
alter default privileges in schema private revoke execute on functions from public;

alter table public.post_media
  add column alt_text text check (char_length(alt_text) <= 1000),
  add column thumb_path text,
  add column caption_track_id text,
  add column captions_not_needed boolean not null default false;

-- ---------------------------------------------------------------------------
-- What still stops a post from going live. Empty array = ready.
-- Takes the post row so BEFORE triggers can check the new values.
-- ---------------------------------------------------------------------------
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
    problems := problems || 'Clips can only be posted to curated channels.';
  elsif p.format <> 'clip' and v_kind <> 'original' then
    problems := problems || 'Photos, carousels, cards and Reels can only be posted to Original channels.';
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
    problems := problems || 'Every image needs alt text.';
  end if;
  if v_missing_file > 0 then
    problems := problems || 'An image has not finished uploading.';
  end if;
  if v_bad_ratio > 0 then
    problems := problems || 'Images must be cropped to 4:5 or 1:1.';
  end if;

  case p.format
    when 'photo' then
      if v_images <> 1 or v_videos <> 0 then
        problems := problems || 'A photo post needs exactly 1 image.';
      end if;
    when 'carousel' then
      if v_images < 2 or v_images > 10 or v_videos <> 0 then
        problems := problems || 'A carousel needs 2 to 10 images.';
      elsif v_ratios > 1 then
        problems := problems || 'All carousel images must use the same ratio.';
      end if;
    when 'card' then
      if v_images <> 1 or v_videos <> 0 then
        problems := problems || 'A card needs its rendered image.';
      end if;
      if p.card is null or jsonb_typeof(p.card) <> 'object' or coalesce(p.card ->> 'template', '') = '' then
        problems := problems || 'A card needs a template and its fields.';
      end if;
    when 'video' then
      if v_videos <> 1 or v_images <> 0 then
        problems := problems || 'A Reel needs exactly 1 video.';
      else
        select * into v_video from public.post_media m where m.post_id = p.id and m.kind = 'video';
        if v_video.status <> 'ready' then
          problems := problems || 'The video is still processing.';
        elsif v_video.duration_seconds is null or v_video.duration_seconds > 91 then
          problems := problems || 'Reels can be at most 90 seconds long.';
        end if;
        if v_video.caption_track_id is null and not v_video.captions_not_needed then
          problems := problems || 'The Reel needs captions, or mark it as having no speech.';
        end if;
      end if;
    when 'clip' then
      if p.clip_platform is null or p.clip_url is null or p.clip_external_id is null then
        problems := problems || 'A clip needs a checked link.';
      end if;
      if v_images + v_videos > 0 then
        problems := problems || 'A clip cannot have uploaded media.';
      end if;
  end case;

  return problems;
end;
$$;

-- ---------------------------------------------------------------------------
-- posts: channel-kind rule always; completeness when scheduled or published.
-- ---------------------------------------------------------------------------
create or replace function private.check_post()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_kind public.channel_kind;
  v_problems text[];
begin
  select c.kind into v_kind from public.channels c where c.id = new.channel_id;
  if new.format = 'clip' and v_kind <> 'curated' then
    raise exception 'Clips can only be posted to curated channels.' using errcode = '23514';
  elsif new.format <> 'clip' and v_kind <> 'original' then
    raise exception 'Photos, carousels, cards and Reels can only be posted to Original channels.'
      using errcode = '23514';
  end if;

  if new.status in ('scheduled', 'published')
     and (tg_op = 'INSERT' or private.content_changed(to_jsonb(old), to_jsonb(new))) then
    if new.publish_at is null then
      new.publish_at := now();
    end if;
    v_problems := private.post_problems(new);
    if cardinality(v_problems) > 0 then
      raise exception '%', array_to_string(v_problems, ' ') using errcode = '23514';
    end if;
  end if;
  return new;
end;
$$;

create trigger check_post before insert or update on public.posts
  for each row execute function private.check_post();

-- post_media: a live post's media cannot change into an incomplete state.
create or replace function private.check_live_post_media()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_post public.posts%rowtype;
  v_problems text[];
begin
  select * into v_post from public.posts p where p.id = coalesce(new.post_id, old.post_id);
  if found and v_post.status in ('scheduled', 'published') then
    v_problems := private.post_problems(v_post);
    if cardinality(v_problems) > 0 then
      raise exception 'This post is live, so its media must stay complete: %', array_to_string(v_problems, ' ')
        using errcode = '23514';
    end if;
  end if;
  return null;
end;
$$;

create trigger check_live_post_media after insert or update or delete on public.post_media
  for each row execute function private.check_live_post_media();

-- channels: kind cannot change while posts would break the format rule.
create or replace function private.check_channel_kind()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.kind = 'curated' and exists (
    select 1 from public.posts p where p.channel_id = new.id and p.format <> 'clip'
  ) then
    raise exception 'This channel has photos, carousels, cards or Reels, so it cannot become curated.'
      using errcode = '23514';
  elsif new.kind = 'original' and exists (
    select 1 from public.posts p where p.channel_id = new.id and p.format = 'clip'
  ) then
    raise exception 'This channel has clips, so it cannot become an Original.' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger check_channel_kind before update of kind on public.channels
  for each row when (old.kind is distinct from new.kind)
  execute function private.check_channel_kind();

-- The same clip cannot be on two posts unless one is archived.
create unique index posts_live_clip_key on public.posts (clip_platform, clip_external_id)
  where format = 'clip' and status <> 'archived';

-- A Story can never point to a clip.
create or replace function private.check_story_post()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.posts p where p.id = new.post_id and p.format = 'clip') then
    raise exception 'Clips cannot be Stories.' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger check_story_post before insert or update of post_id on public.stories
  for each row execute function private.check_story_post();

-- Lets the Studio show why a post is not ready yet.
create or replace function private.post_readiness(p_post_id uuid)
returns text[]
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_post public.posts%rowtype;
begin
  select * into v_post from public.posts p where p.id = p_post_id;
  if not found or not private.is_channel_member(v_post.channel_id) then
    raise exception 'Post not found.' using errcode = '42501';
  end if;
  return private.post_problems(v_post);
end;
$$;

create or replace function public.post_readiness(p_post_id uuid)
returns text[]
language sql
stable
security invoker
set search_path = ''
as $$
  select private.post_readiness(p_post_id);
$$;

revoke all on function private.post_problems(public.posts) from public, anon, authenticated;
revoke all on function private.check_post() from public, anon, authenticated;
revoke all on function private.check_live_post_media() from public, anon, authenticated;
revoke all on function private.check_channel_kind() from public, anon, authenticated;
revoke all on function private.check_story_post() from public, anon, authenticated;
revoke all on function private.post_readiness(uuid) from public, anon;
grant execute on function private.post_readiness(uuid) to authenticated;
revoke all on function public.post_readiness(uuid) from public, anon;
grant execute on function public.post_readiness(uuid) to authenticated;
