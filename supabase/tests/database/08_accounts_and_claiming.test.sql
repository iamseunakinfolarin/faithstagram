-- Accounts and claiming: personal profiles, ministry requests, the platform
-- workspace, the verified badge and deleting an account.
begin;
create extension if not exists pgtap with schema extensions;

select plan(29);

-- People: a guest, Ada (has a profile later), Ben (no profile), Faith (Faithstagram admin).
insert into auth.users (id, email, aud, role, is_anonymous) values
  ('e0000000-0000-4000-8000-000000000001', null, 'authenticated', 'authenticated', true),
  ('e0000000-0000-4000-8000-000000000002', 'ada@gracechurch.org', 'authenticated', 'authenticated', false),
  ('e0000000-0000-4000-8000-000000000003', 'ben@example.com', 'authenticated', 'authenticated', false),
  ('e0000000-0000-4000-8000-000000000004', 'faith@example.com', 'authenticated', 'authenticated', false);
insert into public.workspace_members (workspace_id, user_id, role)
  select id, 'e0000000-0000-4000-8000-000000000004', 'admin' from public.workspaces where is_platform;

-- Two unclaimed ministries, set up by the platform.
insert into public.channels (id, workspace_id, kind, handle, name, stories_per_day, ministry_status)
  select '20000000-0000-4000-8000-0000000000e1', id, 'original', 'grace_test', 'Grace Church', 0, 'unclaimed'
  from public.workspaces where is_platform;
insert into public.channels (id, workspace_id, kind, handle, name, stories_per_day, ministry_status)
  select '20000000-0000-4000-8000-0000000000e2', id, 'original', 'hope_test', 'Hope Church', 0, 'unclaimed'
  from public.workspaces where is_platform;

-- ---------------------------------------------------------------------------
-- Profiles
-- ---------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"e0000000-0000-4000-8000-000000000001","role":"authenticated","is_anonymous":true}', true);
select throws_ok($$ select public.create_profile('guesty', 'Guest', '2000-01-01') $$,
  '42501', null, 'a guest cannot create a profile');

select set_config('request.jwt.claims',
  '{"sub":"e0000000-0000-4000-8000-000000000002","role":"authenticated","email":"ada@gracechurch.org"}', true);
select throws_ok($$ select public.create_profile('ada', 'Ada', (current_date - interval '12 years')::date) $$,
  '22023', 'You need to be 13 or older to create an account.', 'under-13s are refused');
select throws_ok($$ select public.create_profile('grace_test', 'Ada', '2000-01-01') $$,
  '23505', null, 'a profile cannot take a ministry''s handle');
select lives_ok($$ select public.create_profile('Ada_A', 'Ada A', '2000-01-01') $$,
  'a signed-in person aged 13+ creates a profile');
select is((select handle from public.profiles where user_id = 'e0000000-0000-4000-8000-000000000002'), 'ada_a',
  'the handle is stored in lower case');
select throws_ok($$ select public.create_profile('ada_b', 'Ada B', '2000-01-01') $$,
  '23505', null, 'one profile per person');
select throws_ok($$ select * from private.birth_dates $$,
  '42501', null, 'dates of birth are not readable');
select throws_ok($$ insert into public.profiles (user_id, handle, display_name)
  values ('e0000000-0000-4000-8000-000000000002', 'sneaky', 'Sneaky') $$,
  '42501', null, 'profiles are only created through create_profile');
select lives_ok($$ update public.profiles set display_name = 'Ada Lovelace' where user_id = 'e0000000-0000-4000-8000-000000000002' $$,
  'a person edits their own profile');

-- ---------------------------------------------------------------------------
-- Claiming
-- ---------------------------------------------------------------------------
select lives_ok($$ insert into public.ministry_requests (kind, channel_id, ministry_name, contact_name, contact_role, website)
  values ('claim', '20000000-0000-4000-8000-0000000000e1', 'Grace Church', 'Ada Lovelace', 'Pastor', 'https://gracechurch.org') $$,
  'a person with a profile claims an unclaimed ministry');
select is((select requester_email from public.ministry_requests where channel_id = '20000000-0000-4000-8000-0000000000e1'),
  'ada@gracechurch.org', 'the database records the requester''s account email');
select throws_ok($$ insert into public.ministry_requests (kind, channel_id, ministry_name, contact_name, contact_role)
  values ('claim', '20000000-0000-4000-8000-0000000000e1', 'Grace Church', 'Ada', 'Pastor') $$,
  '23505', null, 'one pending claim per person per ministry');
select throws_ok($$ insert into public.ministry_requests (kind, channel_id, ministry_name, contact_name, contact_role, status)
  values ('removal', '20000000-0000-4000-8000-0000000000e2', 'Hope Church', 'Ada', 'Pastor', 'approved') $$,
  '42501', null, 'a requester cannot approve their own request');
update public.ministry_requests set status = 'approved';
select is((select status::text from public.ministry_requests where channel_id = '20000000-0000-4000-8000-0000000000e1'),
  'pending', 'a requester cannot change a request after sending it');
select throws_ok($$ select public.review_ministry_request(
  (select id from public.ministry_requests where channel_id = '20000000-0000-4000-8000-0000000000e1'), true) $$,
  '42501', null, 'only Faithstagram admins review requests');

-- Ben has no profile; the guest is not signed in properly.
select set_config('request.jwt.claims',
  '{"sub":"e0000000-0000-4000-8000-000000000003","role":"authenticated"}', true);
select throws_ok($$ insert into public.ministry_requests (kind, channel_id, ministry_name, contact_name, contact_role)
  values ('claim', '20000000-0000-4000-8000-0000000000e2', 'Hope Church', 'Ben', 'Elder') $$,
  '42501', null, 'a person without a profile cannot send a request');
select is_empty($$ select 1 from public.ministry_requests $$, 'people cannot see other people''s requests');

-- ---------------------------------------------------------------------------
-- Review by a Faithstagram admin
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims',
  '{"sub":"e0000000-0000-4000-8000-000000000004","role":"authenticated"}', true);
select lives_ok($$ select public.review_ministry_request(
  (select id from public.ministry_requests where channel_id = '20000000-0000-4000-8000-0000000000e1'), true, 'Email matches the website.') $$,
  'a Faithstagram admin approves the claim');
reset role;
select is((select ministry_status::text from public.channels where id = '20000000-0000-4000-8000-0000000000e1'), 'claimed',
  'the ministry is now claimed');
select ok(exists (
  select 1 from public.channels c join public.workspace_members m on m.workspace_id = c.workspace_id
  join public.workspaces w on w.id = c.workspace_id
  where c.id = '20000000-0000-4000-8000-0000000000e1' and m.user_id = 'e0000000-0000-4000-8000-000000000002'
    and m.role = 'admin' and not w.is_platform),
  'the channel moved to the ministry''s own workspace, with the claimant as admin');

-- Ada now runs Grace Church.
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"e0000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
select lives_ok($$ update public.channels set bio = 'Welcome to Grace' where id = '20000000-0000-4000-8000-0000000000e1' $$,
  'the ministry edits its channel');
select throws_ok($$ update public.channels set verified = true where id = '20000000-0000-4000-8000-0000000000e1' $$,
  '42501', null, 'a ministry cannot verify itself');
select ok(not private.is_platform_staff(), 'a ministry admin is not Faithstagram staff');
select throws_ok($$ select public.delete_my_account() $$,
  '23514', null, 'the only admin of a ministry cannot delete their account');
select throws_ok($$ insert into public.ministry_requests (kind, channel_id, ministry_name, contact_name, contact_role)
  values ('claim', '20000000-0000-4000-8000-0000000000e1', 'Grace Church', 'Ada', 'Pastor') $$,
  '42501', null, 'a claimed ministry cannot be claimed again');

-- New ministry and removal requests.
select lives_ok($$ insert into public.ministry_requests (kind, proposed_handle, ministry_name, contact_name, contact_role)
  values ('new_ministry', 'joy_test', 'Joy Fellowship', 'Ada', 'Pastor') $$, 'a person applies to bring a new ministry');
select lives_ok($$ insert into public.ministry_requests (kind, channel_id, ministry_name, contact_name, contact_role)
  values ('removal', '20000000-0000-4000-8000-0000000000e2', 'Hope Church', 'Ada', 'Administrator') $$,
  'a person asks for an unclaimed ministry''s content to be removed');

select set_config('request.jwt.claims',
  '{"sub":"e0000000-0000-4000-8000-000000000004","role":"authenticated"}', true);
select public.review_ministry_request(id, true) from public.ministry_requests where status = 'pending' order by created_at;
reset role;
select ok(
  (select ministry_status = 'claimed' from public.channels where handle = 'joy_test')
  and (select status = 'hidden' from public.channels where id = '20000000-0000-4000-8000-0000000000e2'),
  'approving creates the new ministry and hides the removed one');

-- Ben deletes his account.
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"e0000000-0000-4000-8000-000000000003","role":"authenticated"}', true);
select public.delete_my_account();
reset role;
select ok(not exists (select 1 from auth.users where id = 'e0000000-0000-4000-8000-000000000003'),
  'a person can delete their own account');

select * from finish();
rollback;
