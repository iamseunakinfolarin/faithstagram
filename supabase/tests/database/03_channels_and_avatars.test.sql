-- Channels screen permissions: who can create and edit channels, and who can
-- upload avatars to the avatars bucket. Rolled back at the end.
begin;
create extension if not exists pgtap with schema extensions;

select plan(12);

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

insert into public.channels (id, workspace_id, handle, name, status) values
  ('20000000-0000-4000-8000-00000000000a', '10000000-0000-4000-8000-00000000000a', 'test_channel_a', 'Test Channel A', 'active'),
  ('20000000-0000-4000-8000-00000000000b', '10000000-0000-4000-8000-00000000000b', 'test_hidden_b', 'Hidden B', 'hidden');

-- Data rules
select throws_ok(
  $$ insert into public.channels (workspace_id, kind, handle, name, stories_per_day)
     values ('10000000-0000-4000-8000-00000000000a', 'curated', 'curated_x', 'Curated', 2) $$,
  '23514', null, 'a curated channel cannot have Stories'
);
select throws_ok(
  $$ insert into public.channels (workspace_id, handle, name, stories_per_day)
     values ('10000000-0000-4000-8000-00000000000a', 'too_many', 'Too many', 6) $$,
  '23514', null, 'stories_per_day is capped at 5'
);

-- Guest
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"c0000000-0000-4000-8000-000000000001","role":"authenticated","is_anonymous":true}', true);
select is_empty($$ select 1 from public.channels where handle = 'test_hidden_b' $$, 'a guest cannot see a hidden channel');
select throws_ok(
  $$ insert into public.channels (workspace_id, handle, name) values ('10000000-0000-4000-8000-00000000000a', 'guest_made', 'Nope') $$,
  '42501', null, 'a guest cannot create a channel'
);
select throws_ok(
  $$ insert into storage.objects (bucket_id, name, owner_id) values ('avatars', '20000000-0000-4000-8000-00000000000a/guest.png', 'c0000000-0000-4000-8000-000000000001') $$,
  '42501', null, 'a guest cannot upload an avatar'
);

-- Editor in workspace A
select set_config('request.jwt.claims',
  '{"sub":"a0000000-0000-4000-8000-000000000001","role":"authenticated","is_anonymous":false}', true);
select lives_ok(
  $$ insert into public.channels (workspace_id, handle, name, bio, stories_per_day)
     values ('10000000-0000-4000-8000-00000000000a', 'editor_made', 'Editor Made', 'New', 3) $$,
  'an editor can create a channel in their workspace'
);
select throws_ok(
  $$ insert into public.channels (workspace_id, handle, name) values ('10000000-0000-4000-8000-00000000000b', 'intruder', 'Intruder') $$,
  '42501', null, 'an editor cannot create a channel in another workspace'
);
update public.channels set name = 'Renamed A' where id = '20000000-0000-4000-8000-00000000000a';
update public.channels set name = 'Hijacked' where id = '20000000-0000-4000-8000-00000000000b';
select lives_ok(
  $$ insert into storage.objects (bucket_id, name, owner_id) values ('avatars', '20000000-0000-4000-8000-00000000000a/avatar-1.png', 'a0000000-0000-4000-8000-000000000001') $$,
  'an editor can upload an avatar for their channel'
);
select throws_ok(
  $$ insert into storage.objects (bucket_id, name, owner_id) values ('avatars', '20000000-0000-4000-8000-00000000000b/avatar-1.png', 'a0000000-0000-4000-8000-000000000001') $$,
  '42501', null, 'an editor cannot upload an avatar for another workspace''s channel'
);
select throws_ok(
  $$ insert into storage.objects (bucket_id, name, owner_id) values ('avatars', 'not-a-channel/avatar.png', 'a0000000-0000-4000-8000-000000000001') $$,
  '42501', null, 'avatar paths must start with a channel id'
);

reset role;
select is((select name from public.channels where id = '20000000-0000-4000-8000-00000000000a'), 'Renamed A',
  'an editor can edit their workspace''s channel');
select is((select name from public.channels where id = '20000000-0000-4000-8000-00000000000b'), 'Hidden B',
  'an editor cannot edit another workspace''s channel');

select * from finish();
rollback;
