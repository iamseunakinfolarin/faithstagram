-- Phase 2: the daily Story loop and the Studio Story functions.
begin;
create extension if not exists pgtap with schema extensions;

select plan(22);

insert into auth.users (id, email, aud, role, is_anonymous) values
  ('a0000000-0000-4000-8000-000000000001', 'editor-a@test.invalid', 'authenticated', 'authenticated', false),
  ('b0000000-0000-4000-8000-000000000001', 'editor-b@test.invalid', 'authenticated', 'authenticated', false),
  ('c0000000-0000-4000-8000-000000000001', null, 'authenticated', 'authenticated', true);
insert into public.workspaces (id, slug, name) values
  ('10000000-0000-4000-8000-00000000000a', 'test-a', 'Test A'),
  ('10000000-0000-4000-8000-00000000000b', 'test-b', 'Test B');
insert into public.workspace_members (workspace_id, user_id, role) values
  ('10000000-0000-4000-8000-00000000000a', 'a0000000-0000-4000-8000-000000000001', 'editor'),
  ('10000000-0000-4000-8000-00000000000b', 'b0000000-0000-4000-8000-000000000001', 'editor');
-- Stories off while the fixtures are built, so publishing does not fill slots early.
insert into public.channels (id, workspace_id, kind, handle, name, stories_per_day) values
  ('20000000-0000-4000-8000-00000000000a', '10000000-0000-4000-8000-00000000000a', 'original', 'loop_a', 'Loop A', 0);

-- Posts (draft first, media, then published with a back-dated publish_at)
insert into public.posts (id, channel_id, format, status, in_story_loop, card) values
  ('30000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-00000000000a', 'photo', 'draft', true, null),
  ('30000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-00000000000a', 'card', 'draft', true, '{"template":"verse"}'),
  ('30000000-0000-4000-8000-000000000003', '20000000-0000-4000-8000-00000000000a', 'photo', 'draft', true, null),
  ('30000000-0000-4000-8000-000000000004', '20000000-0000-4000-8000-00000000000a', 'photo', 'draft', false, null),
  ('30000000-0000-4000-8000-000000000011', '20000000-0000-4000-8000-00000000000a', 'video', 'draft', true, null),
  ('30000000-0000-4000-8000-000000000012', '20000000-0000-4000-8000-00000000000a', 'video', 'draft', true, null),
  ('30000000-0000-4000-8000-000000000013', '20000000-0000-4000-8000-00000000000a', 'video', 'draft', true, null);
insert into public.post_media (post_id, position, kind, storage_path, width, height, alt_text, status) values
  ('30000000-0000-4000-8000-000000000001', 0, 'image', 'x/1.webp', 1080, 1350, 'One', 'ready'),
  ('30000000-0000-4000-8000-000000000002', 0, 'image', 'x/2.webp', 1080, 1350, 'Two', 'ready'),
  ('30000000-0000-4000-8000-000000000003', 0, 'image', 'x/3.webp', 1080, 1350, 'Three', 'ready'),
  ('30000000-0000-4000-8000-000000000004', 0, 'image', 'x/4.webp', 1080, 1350, 'Four', 'ready');
insert into public.post_media (post_id, position, kind, provider, status, duration_seconds, captions_not_needed) values
  ('30000000-0000-4000-8000-000000000011', 0, 'video', 'mux', 'ready', 190, true),
  ('30000000-0000-4000-8000-000000000012', 0, 'video', 'mux', 'ready', 30, true),
  ('30000000-0000-4000-8000-000000000013', 0, 'video', 'mux', 'ready', 40, true);
update public.posts set status = 'published', publish_at = now() - (case id
    when '30000000-0000-4000-8000-000000000001' then interval '6 days'
    when '30000000-0000-4000-8000-000000000002' then interval '5 days'
    when '30000000-0000-4000-8000-000000000003' then interval '4 days'
    when '30000000-0000-4000-8000-000000000004' then interval '7 days'
    when '30000000-0000-4000-8000-000000000011' then interval '8 days'
    when '30000000-0000-4000-8000-000000000012' then interval '3 days'
    else interval '2 days' end)
where channel_id = '20000000-0000-4000-8000-00000000000a'
  -- The 190-second video cannot be published (Reels are 3 minutes at most), so it stays a draft.
  and id <> '30000000-0000-4000-8000-000000000011';

-- Turning Stories on builds the lineups.
update public.channels set stories_per_day = 3 where id = '20000000-0000-4000-8000-00000000000a';

create temp view live_stories as
  select s.*, (s.story_date - (now() at time zone 'utc')::date) as day_offset
  from public.stories s
  where s.channel_id = '20000000-0000-4000-8000-00000000000a' and s.removed_at is null;
grant select on live_stories to authenticated;

select is((select count(*)::int from live_stories), 9, 'the loop fills 3 days of 3 slots');
select is(
  (select count(distinct story_date)::int from live_stories), 3, 'the slots cover today and the next two days'
);
select is(
  (select post_id from live_stories where day_offset = 0 and position = 1),
  '30000000-0000-4000-8000-000000000001'::uuid,
  'never-used posts come first, oldest first'
);
select is(
  (select post_id from live_stories where day_offset = 1 and position = 1),
  '30000000-0000-4000-8000-000000000012'::uuid,
  'a never-used post goes ahead of posts already used'
);
select is_empty(
  $$ select 1 from live_stories where post_id = '30000000-0000-4000-8000-000000000004' $$,
  'a post kept out of the loop is never picked'
);
select is_empty(
  $$ select 1 from live_stories where post_id = '30000000-0000-4000-8000-000000000011' $$,
  'a video over 3 minutes is never picked'
);
select isnt_empty(
  $$ select story_date from live_stories l join public.posts p on p.id = l.post_id
     where p.format = 'video' group by story_date having count(*) > 1 $$,
  'Reels can fill more than one slot in a day'
);
select is_empty(
  $$ select story_date, post_id from live_stories group by story_date, post_id having count(*) > 1 $$,
  'a post appears at most once in a day'
);

-- A clip on a curated channel is never picked
insert into public.channels (id, workspace_id, kind, handle, name) values
  ('20000000-0000-4000-8000-00000000000c', '10000000-0000-4000-8000-00000000000a', 'curated', 'loop_c', 'Curated');
insert into public.posts (channel_id, format, status, clip_platform, clip_url, clip_external_id) values
  ('20000000-0000-4000-8000-00000000000c', 'clip', 'published', 'youtube', 'https://www.youtube.com/watch?v=loopclip', 'loopclip');
select is_empty(
  $$ select 1 from public.stories s join public.posts p on p.id = s.post_id where p.format = 'clip' $$,
  'a clip is never picked'
);

select is(private.build_story_lineups('20000000-0000-4000-8000-00000000000a'), 0, 'a second run adds nothing');
select is((select count(*)::int from live_stories), 9, 'a second run changes nothing');

-- An emptied slot stays empty
update public.stories set removed_at = now()
where channel_id = '20000000-0000-4000-8000-00000000000a' and removed_at is null
  and story_date = (now() at time zone 'utc')::date + 1 and position = 2;
select private.build_story_lineups('20000000-0000-4000-8000-00000000000a');
select is((select count(*)::int from live_stories), 8, 'the loop does not refill a slot an editor emptied');

-- ---------------------------------------------------------------------------
-- Permissions on the Story functions
-- ---------------------------------------------------------------------------
create temp table today_story as
  select id from live_stories where day_offset = 0 and position = 1;
grant select on today_story to anon, authenticated;

set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select throws_ok(
  $$ select public.next_in_loop((select id from today_story)) $$,
  '42501', null, 'a signed-out visitor cannot run next in loop'
);
select throws_ok(
  $$ select private.build_story_lineups() $$,
  '42501', null, 'a signed-out visitor cannot run the loop'
);
reset role;

set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"c0000000-0000-4000-8000-000000000001","role":"authenticated","is_anonymous":true}', true);
select throws_ok(
  $$ select private.build_story_lineups() $$,
  '42501', null, 'a guest cannot run the loop'
);
select throws_ok(
  $$ select public.next_in_loop((select id from today_story)) $$,
  '42501', null, 'a guest cannot run next in loop'
);

select set_config('request.jwt.claims',
  '{"sub":"b0000000-0000-4000-8000-000000000001","role":"authenticated","is_anonymous":false}', true);
select throws_ok(
  $$ select public.next_in_loop((select id from today_story)) $$,
  '42501', null, 'an editor cannot run next in loop for another workspace''s channel'
);

select set_config('request.jwt.claims',
  '{"sub":"a0000000-0000-4000-8000-000000000001","role":"authenticated","is_anonymous":false}', true);
select isnt(
  public.next_in_loop((select id from today_story)), null,
  'an editor can run next in loop for their own channel'
);
reset role;

select isnt(
  (select post_id from live_stories where day_offset = 0 and position = 1),
  '30000000-0000-4000-8000-000000000001'::uuid,
  'next in loop replaces the Story with a different post'
);

-- Lowering the daily number removes extra loop picks
update public.channels set stories_per_day = 2 where id = '20000000-0000-4000-8000-00000000000a';
select is_empty(
  $$ select 1 from live_stories where position = 3 $$,
  'lowering the daily number removes the extra loop picks'
);

-- Channels can run up to 20 Stories a day
reset role;
select lives_ok(
  $$ update public.channels set stories_per_day = 20 where id = '20000000-0000-4000-8000-00000000000a' $$,
  'a channel can run 20 Stories a day'
);
select throws_ok(
  $$ update public.channels set stories_per_day = 21 where id = '20000000-0000-4000-8000-00000000000a' $$,
  '23514', null, 'a channel cannot run more than 20 Stories a day'
);

select * from finish();
rollback;
