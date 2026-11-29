-- Phase 3: follower counts, and what signed-out visitors and guests can read and write.
begin;
create extension if not exists pgtap with schema extensions;

select plan(24);

insert into auth.users (id, email, aud, role, is_anonymous) values
  ('d0000000-0000-4000-8000-000000000001', null, 'authenticated', 'authenticated', true),
  ('d0000000-0000-4000-8000-000000000002', null, 'authenticated', 'authenticated', true);
insert into public.workspaces (id, slug, name) values ('10000000-0000-4000-8000-0000000000c1', 'test-viewer', 'Test viewer');
insert into public.channels (id, workspace_id, kind, handle, name, stories_per_day) values
  ('20000000-0000-4000-8000-0000000000c1', '10000000-0000-4000-8000-0000000000c1', 'original', 'viewer_test', 'Viewer test', 0);
insert into public.posts (id, channel_id, format, status) values
  ('30000000-0000-4000-8000-0000000000c1', '20000000-0000-4000-8000-0000000000c1', 'photo', 'draft'),
  ('30000000-0000-4000-8000-0000000000c2', '20000000-0000-4000-8000-0000000000c1', 'photo', 'draft');
insert into public.post_media (post_id, position, kind, storage_path, width, height, alt_text, status) values
  ('30000000-0000-4000-8000-0000000000c1', 0, 'image', 'x/c1.webp', 1080, 1350, 'Live', 'ready'),
  ('30000000-0000-4000-8000-0000000000c2', 0, 'image', 'x/c2.webp', 1080, 1350, 'Draft', 'ready');
update public.posts set status = 'published', publish_at = now() - interval '1 hour'
  where id = '30000000-0000-4000-8000-0000000000c1';
-- One Story today from the live post.
update public.channels set stories_per_day = 1 where id = '20000000-0000-4000-8000-0000000000c1';
create temp table fx as
  select id as story_id from public.stories
  where channel_id = '20000000-0000-4000-8000-0000000000c1' and removed_at is null
  order by story_date limit 1;
grant select on fx to anon, authenticated;

-- ---------------------------------------------------------------------------
-- follower_count
-- ---------------------------------------------------------------------------
select is((select follower_count from public.channels where id = '20000000-0000-4000-8000-0000000000c1'), 0,
  'a new channel has no followers');
insert into public.follows (guest_id, channel_id) values
  ('d0000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-0000000000c1'),
  ('d0000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-0000000000c1');
select is((select follower_count from public.channels where id = '20000000-0000-4000-8000-0000000000c1'), 2,
  'each follow adds one');
delete from public.follows where guest_id = 'd0000000-0000-4000-8000-000000000002';
select is((select follower_count from public.channels where id = '20000000-0000-4000-8000-0000000000c1'), 1,
  'an unfollow takes one away');
update public.channels set follower_count = 0 where id = '20000000-0000-4000-8000-0000000000c1';
delete from public.follows where guest_id = 'd0000000-0000-4000-8000-000000000001';
select is((select follower_count from public.channels where id = '20000000-0000-4000-8000-0000000000c1'), 0,
  'the count never goes below zero');
select is((select count(*)::int from fx), 1, 'the fixture has a live Story');

-- ---------------------------------------------------------------------------
-- Signed-out visitors read live content only
-- ---------------------------------------------------------------------------
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select isnt_empty($$ select 1 from public.channels where id = '20000000-0000-4000-8000-0000000000c1' $$,
  'a visitor can read an active channel');
select isnt_empty($$ select 1 from public.posts where id = '30000000-0000-4000-8000-0000000000c1' $$,
  'a visitor can read a live post');
select is_empty($$ select 1 from public.posts where id = '30000000-0000-4000-8000-0000000000c2' $$,
  'a visitor cannot read a draft');
select isnt_empty($$ select 1 from public.post_media where post_id = '30000000-0000-4000-8000-0000000000c1' $$,
  'a visitor can read a live post''s media');
select is_empty($$ select 1 from public.post_media where post_id = '30000000-0000-4000-8000-0000000000c2' $$,
  'a visitor cannot read a draft''s media');
select isnt_empty($$ select 1 from public.stories where id = (select story_id from fx) $$,
  'a visitor can read a live Story');
select is_empty($$ select 1 from public.follows $$, 'a visitor cannot read follows');
select is_empty($$ select 1 from public.story_views $$, 'a visitor cannot read Story views');
select throws_ok(
  $$ insert into public.likes (guest_id, post_id) values ('d0000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-0000000000c1') $$,
  '42501', null, 'a visitor cannot like without a session');

-- ---------------------------------------------------------------------------
-- A guest writes only their own rows, on live content
-- ---------------------------------------------------------------------------
reset role;
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"d0000000-0000-4000-8000-000000000001","role":"authenticated","is_anonymous":true}', true);
select lives_ok($$ insert into public.likes (post_id) values ('30000000-0000-4000-8000-0000000000c1') $$,
  'a guest can like a live post');
select lives_ok($$ insert into public.saves (post_id) values ('30000000-0000-4000-8000-0000000000c1') $$,
  'a guest can save a live post');
select lives_ok($$ insert into public.shares (post_id, target) values ('30000000-0000-4000-8000-0000000000c1', 'copy_link') $$,
  'a guest can record a share');
select lives_ok($$ insert into public.follows (channel_id) values ('20000000-0000-4000-8000-0000000000c1') $$,
  'a guest can follow a channel');
select lives_ok($$ insert into public.story_views (story_id) select story_id from fx $$,
  'a guest can record a Story view');
select throws_ok(
  $$ insert into public.likes (guest_id, post_id) values ('d0000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-0000000000c1') $$,
  '42501', null, 'a guest cannot like as someone else');
select throws_ok(
  $$ insert into public.likes (post_id) values ('30000000-0000-4000-8000-0000000000c2') $$,
  '42501', null, 'a guest cannot like a draft');

-- Guest 2 sees none of guest 1's rows and cannot remove them.
select set_config('request.jwt.claims',
  '{"sub":"d0000000-0000-4000-8000-000000000002","role":"authenticated","is_anonymous":true}', true);
select is_empty($$ select 1 from public.likes union all select 1 from public.saves
  union all select 1 from public.follows union all select 1 from public.story_views $$,
  'a guest cannot read another guest''s activity');
delete from public.follows where guest_id = 'd0000000-0000-4000-8000-000000000001';
reset role;
select is((select count(*)::int from public.follows where guest_id = 'd0000000-0000-4000-8000-000000000001'), 1,
  'a guest cannot remove another guest''s follow');
select is((select follower_count from public.channels where id = '20000000-0000-4000-8000-0000000000c1'), 1,
  'the follower count matches the follows');

select * from finish();
rollback;
