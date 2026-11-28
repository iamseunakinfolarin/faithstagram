-- Phase 2 post rules: completeness before going live, channel kinds,
-- one live post per clip, and no clips in Stories. Rolled back at the end.
begin;
create extension if not exists pgtap with schema extensions;

select plan(12);

insert into public.workspaces (id, slug, name) values
  ('10000000-0000-4000-8000-00000000000a', 'test-a', 'Test A');
insert into public.channels (id, workspace_id, kind, handle, name, stories_per_day) values
  ('20000000-0000-4000-8000-00000000000a', '10000000-0000-4000-8000-00000000000a', 'original', 'test_original', 'Original', 0),
  ('20000000-0000-4000-8000-00000000000c', '10000000-0000-4000-8000-00000000000a', 'curated', 'test_curated', 'Curated', 0);

-- A photo whose image has no alt text
insert into public.posts (id, channel_id, format, status) values
  ('30000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-00000000000a', 'photo', 'draft');
insert into public.post_media (post_id, position, kind, storage_path, width, height, status) values
  ('30000000-0000-4000-8000-000000000001', 0, 'image', 'x/1.webp', 1080, 1350, 'ready');

select throws_ok(
  $$ update public.posts set status = 'published' where id = '30000000-0000-4000-8000-000000000001' $$,
  '23514', null, 'a post cannot be published while an image lacks alt text'
);

update public.post_media set alt_text = 'A sunrise over hills'
where post_id = '30000000-0000-4000-8000-000000000001';
select lives_ok(
  $$ update public.posts set status = 'published' where id = '30000000-0000-4000-8000-000000000001' $$,
  'a complete photo can be published'
);
select throws_ok(
  $$ update public.post_media set alt_text = '' where post_id = '30000000-0000-4000-8000-000000000001' $$,
  '23514', null, 'a live post''s image cannot lose its alt text'
);

-- A Reel whose video is still processing
insert into public.posts (id, channel_id, format, status) values
  ('30000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-00000000000a', 'video', 'draft');
insert into public.post_media (post_id, position, kind, provider, status, duration_seconds, captions_not_needed) values
  ('30000000-0000-4000-8000-000000000002', 0, 'video', 'mux', 'processing', 30, true);
select throws_ok(
  $$ update public.posts set status = 'published' where id = '30000000-0000-4000-8000-000000000002' $$,
  '23514', null, 'a Reel cannot be published while its video is processing'
);
update public.post_media set status = 'ready', duration_seconds = 155
where post_id = '30000000-0000-4000-8000-000000000002';
select throws_ok(
  $$ update public.posts set status = 'scheduled', publish_at = now() + interval '1 hour'
     where id = '30000000-0000-4000-8000-000000000002' $$,
  '23514', null, 'a Reel over 2.5 minutes cannot be scheduled'
);

-- Carousel images must share one ratio
insert into public.posts (id, channel_id, format, status) values
  ('30000000-0000-4000-8000-000000000003', '20000000-0000-4000-8000-00000000000a', 'carousel', 'draft');
insert into public.post_media (post_id, position, kind, storage_path, width, height, alt_text, status) values
  ('30000000-0000-4000-8000-000000000003', 0, 'image', 'x/a.webp', 1080, 1350, 'One', 'ready'),
  ('30000000-0000-4000-8000-000000000003', 1, 'image', 'x/b.webp', 1080, 1080, 'Two', 'ready');
select throws_ok(
  $$ update public.posts set status = 'published' where id = '30000000-0000-4000-8000-000000000003' $$,
  '23514', null, 'a carousel with mixed ratios cannot be published'
);

-- Formats and channel kinds
select throws_ok(
  $$ insert into public.posts (channel_id, format, status, clip_platform, clip_url, clip_external_id)
     values ('20000000-0000-4000-8000-00000000000a', 'clip', 'draft', 'youtube', 'https://www.youtube.com/watch?v=abc', 'abc') $$,
  '23514', null, 'a clip cannot be posted to an Original'
);
select throws_ok(
  $$ insert into public.posts (channel_id, format, status) values ('20000000-0000-4000-8000-00000000000c', 'photo', 'draft') $$,
  '23514', null, 'a photo cannot be posted to a curated channel'
);
select throws_ok(
  $$ update public.channels set kind = 'curated' where id = '20000000-0000-4000-8000-00000000000a' $$,
  '23514', null, 'an Original with photos cannot become curated'
);

-- One live post per clip
insert into public.posts (id, channel_id, format, status, clip_platform, clip_url, clip_external_id) values
  ('30000000-0000-4000-8000-000000000004', '20000000-0000-4000-8000-00000000000c', 'clip', 'published',
   'youtube', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', 'dQw4w9WgXcQ');
select throws_ok(
  $$ insert into public.posts (channel_id, format, status, clip_platform, clip_url, clip_external_id)
     values ('20000000-0000-4000-8000-00000000000c', 'clip', 'draft', 'youtube',
             'https://www.youtube.com/watch?v=dQw4w9WgXcQ', 'dQw4w9WgXcQ') $$,
  '23505', null, 'the same clip cannot be on two live posts'
);
update public.posts set status = 'archived' where id = '30000000-0000-4000-8000-000000000004';
select lives_ok(
  $$ insert into public.posts (channel_id, format, status, clip_platform, clip_url, clip_external_id)
     values ('20000000-0000-4000-8000-00000000000c', 'clip', 'draft', 'youtube',
             'https://www.youtube.com/watch?v=dQw4w9WgXcQ', 'dQw4w9WgXcQ') $$,
  'a clip can be posted again once the earlier post is archived'
);

-- Stories never point to clips
select throws_ok(
  $$ insert into public.stories (channel_id, story_date, position, post_id)
     values ('20000000-0000-4000-8000-00000000000c', current_date, 1, '30000000-0000-4000-8000-000000000004') $$,
  '23514', null, 'a Story cannot point to a clip'
);

select * from finish();
rollback;
