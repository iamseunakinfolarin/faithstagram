-- Personal posting: moderation can't be bypassed, visibility, audiences,
-- under-18 prayer posts, blocks, reactions and reports.
begin;
create extension if not exists pgtap with schema extensions;

select plan(20);

insert into auth.users (id, email, aud, role, is_anonymous) values
  ('f0000000-0000-4000-8000-000000000001', 'ada@example.com', 'authenticated', 'authenticated', false),
  ('f0000000-0000-4000-8000-000000000002', 'ben@example.com', 'authenticated', 'authenticated', false),
  ('f0000000-0000-4000-8000-000000000003', 'teen@example.com', 'authenticated', 'authenticated', false),
  ('f0000000-0000-4000-8000-000000000004', 'staff@example.com', 'authenticated', 'authenticated', false),
  ('f0000000-0000-4000-8000-000000000005', null, 'authenticated', 'authenticated', true),
  ('f0000000-0000-4000-8000-000000000006', 'r3@example.com', 'authenticated', 'authenticated', false);
insert into public.profiles (user_id, handle, display_name) values
  ('f0000000-0000-4000-8000-000000000001', 'ada_t', 'Ada'),
  ('f0000000-0000-4000-8000-000000000002', 'ben_t', 'Ben'),
  ('f0000000-0000-4000-8000-000000000003', 'teen_t', 'Teen'),
  ('f0000000-0000-4000-8000-000000000006', 'rae_t', 'Rae');
insert into private.birth_dates (user_id, born_on) values
  ('f0000000-0000-4000-8000-000000000001', '1990-01-01'),
  ('f0000000-0000-4000-8000-000000000002', '1990-01-01'),
  ('f0000000-0000-4000-8000-000000000003', (current_date - interval '15 years')::date),
  ('f0000000-0000-4000-8000-000000000006', '1990-01-01');
insert into public.workspace_members (workspace_id, user_id, role)
  select id, 'f0000000-0000-4000-8000-000000000004', 'editor' from public.workspaces where is_platform;

-- ---------------------------------------------------------------------------
-- Ada posts; she cannot clear it herself
-- ---------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"f0000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
select lives_ok($$ insert into public.community_posts (id, category, body, moderation_status, featured_at)
  values ('c0000000-0000-4000-8000-000000000001', 'testimony', 'God provided for us this week.', 'clear', now()) $$,
  'a person with a profile shares a post');
select is((select moderation_status::text from public.community_posts where id = 'c0000000-0000-4000-8000-000000000001'),
  'pending', 'every new post starts pending, whatever the author sends');
select is((select featured_at from public.community_posts where id = 'c0000000-0000-4000-8000-000000000001'),
  null, 'authors cannot feature their own posts');
update public.community_posts set moderation_status = 'clear' where id = 'c0000000-0000-4000-8000-000000000001';
select is((select moderation_status::text from public.community_posts where id = 'c0000000-0000-4000-8000-000000000001'),
  'pending', 'authors cannot clear their own posts');

-- Guests cannot post.
select set_config('request.jwt.claims', '{"sub":"f0000000-0000-4000-8000-000000000005","role":"authenticated","is_anonymous":true}', true);
select throws_ok($$ insert into public.community_posts (category, body, author_id)
  values ('encouragement', 'hi', 'f0000000-0000-4000-8000-000000000005') $$, null, null, 'guests cannot post');
select is_empty($$ select 1 from public.community_posts $$, 'a pending post is hidden from others');

-- The server clears it.
reset role;
set local role service_role;
update public.community_posts set moderation_status = 'clear', moderated_at = now()
  where id = 'c0000000-0000-4000-8000-000000000001';
reset role;

set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select isnt_empty($$ select 1 from public.community_posts where id = 'c0000000-0000-4000-8000-000000000001' $$,
  'a cleared post is visible to signed-out visitors');
reset role;

-- Editing sends it back for checking.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"f0000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
update public.community_posts set body = 'God provided for us again.' where id = 'c0000000-0000-4000-8000-000000000001';
select is((select moderation_status::text from public.community_posts where id = 'c0000000-0000-4000-8000-000000000001'),
  'pending', 'editing the words sends the post back for checking');
reset role;
set local role service_role;
update public.community_posts set moderation_status = 'clear' where id = 'c0000000-0000-4000-8000-000000000001';
reset role;

-- ---------------------------------------------------------------------------
-- Followers-only posts, and the under-18 prayer rule
-- ---------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"f0000000-0000-4000-8000-000000000003","role":"authenticated"}', true);
insert into public.community_posts (id, category, body, audience)
  values ('c0000000-0000-4000-8000-000000000002', 'prayer', 'Please pray for my exams.', 'everyone');
select is((select audience::text from public.community_posts where id = 'c0000000-0000-4000-8000-000000000002'),
  'followers', 'an under-18''s prayer post is kept to followers');
reset role;
set local role service_role;
update public.community_posts set moderation_status = 'clear' where id = 'c0000000-0000-4000-8000-000000000002';
reset role;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"f0000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
select is_empty($$ select 1 from public.community_posts where id = 'c0000000-0000-4000-8000-000000000002' $$,
  'a followers-only post is hidden from people who do not follow');
insert into public.person_follows (followee_id) values ('f0000000-0000-4000-8000-000000000003');
select isnt_empty($$ select 1 from public.community_posts where id = 'c0000000-0000-4000-8000-000000000002' $$,
  'followers see followers-only posts');

-- ---------------------------------------------------------------------------
-- Reactions
-- ---------------------------------------------------------------------------
select lives_ok($$ insert into public.community_reactions (post_id, kind) values ('c0000000-0000-4000-8000-000000000001', 'amen') $$,
  'people react to a cleared post');
select throws_ok($$ insert into public.community_reactions (post_id, kind, user_id)
  values ('c0000000-0000-4000-8000-000000000001', 'praying', 'f0000000-0000-4000-8000-000000000006') $$,
  '42501', null, 'nobody reacts as someone else');

select set_config('request.jwt.claims', '{"sub":"f0000000-0000-4000-8000-000000000006","role":"authenticated"}', true);
select is_empty($$ select 1 from public.community_reactions $$, 'reaction counts are not public');
select set_config('request.jwt.claims', '{"sub":"f0000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
select is((select count(*)::int from public.community_reactions where post_id = 'c0000000-0000-4000-8000-000000000001'), 1,
  'authors see reactions to their own posts');

-- ---------------------------------------------------------------------------
-- Blocks
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"f0000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
insert into public.user_blocks (blocked_id) values ('f0000000-0000-4000-8000-000000000001');
select is_empty($$ select 1 from public.community_posts where author_id = 'f0000000-0000-4000-8000-000000000001' $$,
  'blocking someone hides their posts');
select set_config('request.jwt.claims', '{"sub":"f0000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
select is_empty($$ select 1 from public.user_blocks $$, 'people cannot see who blocked them');

-- ---------------------------------------------------------------------------
-- Reports: three open reports hide a post
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"f0000000-0000-4000-8000-000000000006","role":"authenticated"}', true);
insert into public.community_reports (post_id, reason) values ('c0000000-0000-4000-8000-000000000001', 'not_edifying');
select set_config('request.jwt.claims', '{"sub":"f0000000-0000-4000-8000-000000000005","role":"authenticated","is_anonymous":true}', true);
insert into public.community_reports (post_id, reason) values ('c0000000-0000-4000-8000-000000000001', 'spam');
select set_config('request.jwt.claims', '{"sub":"f0000000-0000-4000-8000-000000000003","role":"authenticated"}', true);
insert into public.community_reports (post_id, reason) values ('c0000000-0000-4000-8000-000000000001', 'other');
reset role;
select is((select moderation_status::text from public.community_posts where id = 'c0000000-0000-4000-8000-000000000001'),
  'held', 'three open reports hide the post until staff review it');

-- ---------------------------------------------------------------------------
-- Faithstagram staff review
-- ---------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"f0000000-0000-4000-8000-000000000004","role":"authenticated"}', true);
select is((select count(*)::int from public.community_reports), 3, 'Faithstagram staff see every report');
update public.community_posts set moderation_status = 'clear', body = 'Staff rewrote this'
  where id = 'c0000000-0000-4000-8000-000000000001';
reset role;
select ok(
  (select moderation_status = 'clear' and body = 'God provided for us again.' and moderated_by = 'f0000000-0000-4000-8000-000000000004'
   from public.community_posts where id = 'c0000000-0000-4000-8000-000000000001'),
  'staff can restore a post but cannot change what the author wrote');

select * from finish();
rollback;
