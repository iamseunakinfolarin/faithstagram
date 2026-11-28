-- Row-level security tests. Everything runs inside one transaction and is
-- rolled back, so it leaves no data behind.
--
-- Cast:
--   editor_a  editor in workspace A      admin_a  admin in workspace A
--   editor_b  editor in workspace B
--   guest_1, guest_2  anonymous sign-ins (is_anonymous = true)
begin;
create extension if not exists pgtap with schema extensions;

select plan(41);

-- ---------------------------------------------------------------------------
-- Fixtures (as the table owner, bypassing RLS)
-- ---------------------------------------------------------------------------
insert into auth.users (id, email, aud, role, is_anonymous) values
  ('a0000000-0000-4000-8000-000000000001', 'editor-a@test.invalid', 'authenticated', 'authenticated', false),
  ('a0000000-0000-4000-8000-000000000002', 'admin-a@test.invalid', 'authenticated', 'authenticated', false),
  ('b0000000-0000-4000-8000-000000000001', 'editor-b@test.invalid', 'authenticated', 'authenticated', false),
  ('c0000000-0000-4000-8000-000000000001', null, 'authenticated', 'authenticated', true),
  ('c0000000-0000-4000-8000-000000000002', null, 'authenticated', 'authenticated', true);

insert into public.workspaces (id, slug, name) values
  ('10000000-0000-4000-8000-00000000000a', 'test-a', 'Test A'),
  ('10000000-0000-4000-8000-00000000000b', 'test-b', 'Test B');

insert into public.workspace_members (workspace_id, user_id, role) values
  ('10000000-0000-4000-8000-00000000000a', 'a0000000-0000-4000-8000-000000000001', 'editor'),
  ('10000000-0000-4000-8000-00000000000a', 'a0000000-0000-4000-8000-000000000002', 'admin'),
  ('10000000-0000-4000-8000-00000000000b', 'b0000000-0000-4000-8000-000000000001', 'editor');

insert into public.channels (id, workspace_id, handle, name, stories_per_day) values
  ('20000000-0000-4000-8000-00000000000a', '10000000-0000-4000-8000-00000000000a', 'test_channel_a', 'Test Channel A', 0),
  ('20000000-0000-4000-8000-00000000000b', '10000000-0000-4000-8000-00000000000b', 'test_channel_b', 'Test Channel B', 0);

-- Posts start as drafts; Phase 2 rules require complete media before going live.
insert into public.posts (id, channel_id, format, caption, status) values
  ('30000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-00000000000a', 'photo', 'Live post', 'draft'),
  ('30000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-00000000000a', 'photo', 'Draft post', 'draft'),
  ('30000000-0000-4000-8000-000000000003', '20000000-0000-4000-8000-00000000000a', 'photo', 'Future post', 'draft'),
  ('30000000-0000-4000-8000-000000000004', '20000000-0000-4000-8000-00000000000a', 'photo', 'Second live post', 'draft');

insert into public.post_media (id, post_id, position, kind, storage_path, width, height, alt_text, status) values
  ('40000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', 0, 'image', 'test/live.webp', 1080, 1350, 'Live', 'ready'),
  ('40000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000002', 0, 'image', 'test/draft.webp', 1080, 1350, 'Draft', 'ready'),
  ('40000000-0000-4000-8000-000000000003', '30000000-0000-4000-8000-000000000003', 0, 'image', 'test/future.webp', 1080, 1350, 'Future', 'ready'),
  ('40000000-0000-4000-8000-000000000004', '30000000-0000-4000-8000-000000000004', 0, 'image', 'test/live2.webp', 1080, 1350, 'Live two', 'ready');

update public.posts set status = 'published', publish_at = now() - interval '1 hour'
where id = '30000000-0000-4000-8000-000000000001';
update public.posts set status = 'published', publish_at = now() - interval '2 hours'
where id = '30000000-0000-4000-8000-000000000004';
update public.posts set status = 'scheduled', publish_at = now() + interval '1 day'
where id = '30000000-0000-4000-8000-000000000003';

insert into public.stories (id, channel_id, story_date, position, post_id, media_id, removed_at) values
  ('50000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-00000000000a', current_date, 1,
   '30000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000001', null),
  ('50000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-00000000000a', current_date, 2,
   '30000000-0000-4000-8000-000000000004', '40000000-0000-4000-8000-000000000004', now());

-- guest_2 already has one of everything
insert into public.likes (guest_id, post_id) values ('c0000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000001');
insert into public.saves (guest_id, post_id) values ('c0000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000001');
insert into public.shares (guest_id, post_id, target) values ('c0000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000001', 'copy_link');
insert into public.follows (guest_id, channel_id) values ('c0000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-00000000000a');
insert into public.story_views (guest_id, story_id) values ('c0000000-0000-4000-8000-000000000002', '50000000-0000-4000-8000-000000000001');
insert into public.candidates (id, platform, url, external_id) values
  ('60000000-0000-4000-8000-000000000001', 'youtube', 'https://www.youtube.com/watch?v=guest2clip', 'guest2clip');
insert into public.recommendations (candidate_id, guest_id, note) values
  ('60000000-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000002', 'Guest two''s private note');
insert into public.reports (post_id, reporter_id, reason) values
  ('30000000-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000002', 'Guest two''s report');

-- ---------------------------------------------------------------------------
-- Counters are kept by triggers
-- ---------------------------------------------------------------------------
select is((select like_count from public.posts where id = '30000000-0000-4000-8000-000000000001'), 1, 'a like increments like_count');
select is((select share_count from public.posts where id = '30000000-0000-4000-8000-000000000001'), 1, 'a share increments share_count');
select is((select view_count from public.stories where id = '50000000-0000-4000-8000-000000000001'), 1, 'a story view increments view_count');
select is((select suggest_count from public.candidates where id = '60000000-0000-4000-8000-000000000001'), 1, 'a recommendation increments suggest_count');

-- ---------------------------------------------------------------------------
-- Signed-out visitor (anon role, no JWT subject)
-- ---------------------------------------------------------------------------
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);

select results_eq(
  $$ select id from public.posts where channel_id = '20000000-0000-4000-8000-00000000000a' order by caption $$,
  $$ values ('30000000-0000-4000-8000-000000000001'::uuid), ('30000000-0000-4000-8000-000000000004'::uuid) $$,
  'a signed-out visitor sees only live posts, not drafts or scheduled posts'
);
select is((select count(*)::int from public.post_media where post_id = '30000000-0000-4000-8000-000000000002'), 0,
  'a signed-out visitor cannot read a draft''s media');
select isnt_empty($$ select 1 from public.scripture where book = 'John' and chapter = 3 and verse = 16 $$,
  'a signed-out visitor can read Scripture');
select throws_ok(
  $$ insert into public.posts (channel_id, format, status) values ('20000000-0000-4000-8000-00000000000a', 'photo', 'draft') $$,
  '42501', null, 'a signed-out visitor cannot create a post'
);

-- ---------------------------------------------------------------------------
-- Guest 1 (anonymous sign-in)
-- ---------------------------------------------------------------------------
reset role;
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"c0000000-0000-4000-8000-000000000001","role":"authenticated","is_anonymous":true}', true);

-- posts
select throws_ok(
  $$ insert into public.posts (channel_id, format, status) values ('20000000-0000-4000-8000-00000000000a', 'photo', 'draft') $$,
  '42501', null, 'a guest cannot create a post'
);
select is_empty($$ select 1 from public.posts where id = '30000000-0000-4000-8000-000000000002' $$,
  'a guest cannot read a draft');
select is_empty($$ select 1 from public.posts where id = '30000000-0000-4000-8000-000000000003' $$,
  'a guest cannot read a post scheduled for the future');
select isnt_empty($$ select 1 from public.posts where id = '30000000-0000-4000-8000-000000000001' $$,
  'a guest can read a live post');

-- engagement: only their own rows
select is_empty($$ select 1 from public.likes $$, 'a guest cannot read another guest''s likes');
select is_empty($$ select 1 from public.saves $$, 'a guest cannot read another guest''s saves');
select is_empty($$ select 1 from public.shares $$, 'a guest cannot read another guest''s shares');
select is_empty($$ select 1 from public.follows $$, 'a guest cannot read another guest''s follows');
select is_empty($$ select 1 from public.story_views $$, 'a guest cannot read another guest''s story views');

insert into public.likes (post_id) values ('30000000-0000-4000-8000-000000000001');
insert into public.saves (post_id) values ('30000000-0000-4000-8000-000000000001');
insert into public.follows (channel_id) values ('20000000-0000-4000-8000-00000000000a');
insert into public.story_views (story_id) values ('50000000-0000-4000-8000-000000000001');

select results_eq($$ select guest_id from public.likes $$,
  $$ values ('c0000000-0000-4000-8000-000000000001'::uuid) $$, 'a guest reads only their own likes');
select results_eq($$ select guest_id from public.saves $$,
  $$ values ('c0000000-0000-4000-8000-000000000001'::uuid) $$, 'a guest reads only their own saves');
select results_eq($$ select guest_id from public.follows $$,
  $$ values ('c0000000-0000-4000-8000-000000000001'::uuid) $$, 'a guest reads only their own follows');
select results_eq($$ select guest_id from public.story_views $$,
  $$ values ('c0000000-0000-4000-8000-000000000001'::uuid) $$, 'a guest reads only their own story views');

select throws_ok(
  $$ insert into public.likes (guest_id, post_id) values ('c0000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000004') $$,
  '42501', null, 'a guest cannot like on another guest''s behalf'
);
select throws_ok(
  $$ insert into public.likes (post_id) values ('30000000-0000-4000-8000-000000000002') $$,
  '42501', null, 'a guest cannot like a draft'
);

-- stories
select results_eq($$ select id from public.stories $$,
  $$ values ('50000000-0000-4000-8000-000000000001'::uuid) $$,
  'a guest reads live stories but not removed ones');
select throws_ok(
  $$ insert into public.stories (channel_id, story_date, position, post_id)
     values ('20000000-0000-4000-8000-00000000000a', current_date, 3, '30000000-0000-4000-8000-000000000001') $$,
  '42501', null, 'a guest cannot create a story'
);
update public.stories set removed_at = now() where id = '50000000-0000-4000-8000-000000000001';
delete from public.stories where id = '50000000-0000-4000-8000-000000000001';

-- suggestions
select lives_ok(
  $$ select public.suggest_clip('youtube', 'https://www.youtube.com/watch?v=guest1clip', 'guest1clip', 'Great clip', null) $$,
  'a guest can add a suggestion'
);
select results_eq($$ select guest_id from public.recommendations $$,
  $$ values ('c0000000-0000-4000-8000-000000000001'::uuid) $$,
  'a guest reads only their own suggestions');
select is_empty($$ select 1 from public.candidates $$, 'a guest cannot read the candidates list');
select is_empty($$ select 1 from public.reports $$, 'a guest cannot read another guest''s reports');

-- staff-only data
select is_empty($$ select 1 from public.workspace_members $$, 'a guest cannot read staff membership');
select is_empty($$ select 1 from public.audit_log $$, 'a guest cannot read the audit log');

-- ---------------------------------------------------------------------------
-- Back as owner: guest changes to stories had no effect; counters moved
-- ---------------------------------------------------------------------------
reset role;
select is(
  (select removed_at from public.stories where id = '50000000-0000-4000-8000-000000000001'),
  null, 'a guest cannot change or delete a story'
);
select is((select like_count from public.posts where id = '30000000-0000-4000-8000-000000000001'), 2,
  'like_count reflects both guests');

-- ---------------------------------------------------------------------------
-- Editor in workspace A
-- ---------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"a0000000-0000-4000-8000-000000000001","role":"authenticated","is_anonymous":false}', true);

select lives_ok(
  $$ insert into public.posts (channel_id, format, caption, status) values ('20000000-0000-4000-8000-00000000000a', 'photo', 'Editor draft', 'draft') $$,
  'an editor can create a post for a channel in their workspace'
);
select throws_ok(
  $$ insert into public.posts (channel_id, format, caption, status) values ('20000000-0000-4000-8000-00000000000b', 'photo', 'Intruder', 'draft') $$,
  '42501', null, 'an editor cannot create a post for another workspace''s channel'
);
select isnt_empty($$ select 1 from public.posts where id = '30000000-0000-4000-8000-000000000002' $$,
  'an editor can read their workspace''s drafts');
select throws_ok(
  $$ insert into public.workspace_members (workspace_id, user_id, role) values ('10000000-0000-4000-8000-00000000000a', 'c0000000-0000-4000-8000-000000000001', 'editor') $$,
  '42501', null, 'an editor cannot add staff'
);

-- ---------------------------------------------------------------------------
-- Editor in workspace B cannot see workspace A's drafts
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims',
  '{"sub":"b0000000-0000-4000-8000-000000000001","role":"authenticated","is_anonymous":false}', true);
select is_empty($$ select 1 from public.posts where id = '30000000-0000-4000-8000-000000000002' $$,
  'an editor cannot read another workspace''s drafts');

-- ---------------------------------------------------------------------------
-- Admin in workspace A manages members
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims',
  '{"sub":"a0000000-0000-4000-8000-000000000002","role":"authenticated","is_anonymous":false}', true);
select lives_ok(
  $$ insert into public.workspace_members (workspace_id, user_id, role) values ('10000000-0000-4000-8000-00000000000a', 'b0000000-0000-4000-8000-000000000001', 'editor') $$,
  'an admin can add staff to their workspace'
);
select isnt_empty($$ select 1 from public.audit_log where entity = 'workspace_members' $$,
  'staff changes are written to the audit log, readable by admins');

-- ---------------------------------------------------------------------------
-- A staff member's anonymous session never counts as staff
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims',
  '{"sub":"a0000000-0000-4000-8000-000000000001","role":"authenticated","is_anonymous":true}', true);
select is_empty($$ select 1 from public.posts where id = '30000000-0000-4000-8000-000000000002' $$,
  'an anonymous token is never treated as staff');

reset role;
select * from finish();
rollback;
