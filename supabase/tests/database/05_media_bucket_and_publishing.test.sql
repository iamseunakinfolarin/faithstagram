-- Phase 2: media bucket permissions and the scheduled publisher.
begin;
create extension if not exists pgtap with schema extensions;

select plan(7);

insert into auth.users (id, email, aud, role, is_anonymous) values
  ('a0000000-0000-4000-8000-000000000001', 'editor-a@test.invalid', 'authenticated', 'authenticated', false),
  ('c0000000-0000-4000-8000-000000000001', null, 'authenticated', 'authenticated', true);
insert into public.workspaces (id, slug, name) values
  ('10000000-0000-4000-8000-00000000000a', 'test-a', 'Test A'),
  ('10000000-0000-4000-8000-00000000000b', 'test-b', 'Test B');
insert into public.workspace_members (workspace_id, user_id, role) values
  ('10000000-0000-4000-8000-00000000000a', 'a0000000-0000-4000-8000-000000000001', 'editor');
insert into public.channels (id, workspace_id, kind, handle, name, stories_per_day) values
  ('20000000-0000-4000-8000-00000000000a', '10000000-0000-4000-8000-00000000000a', 'original', 'test_a', 'A', 0),
  ('20000000-0000-4000-8000-00000000000b', '10000000-0000-4000-8000-00000000000b', 'original', 'test_b', 'B', 0);

-- ---------------------------------------------------------------------------
-- media bucket
-- ---------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"a0000000-0000-4000-8000-000000000001","role":"authenticated","is_anonymous":false}', true);
select lives_ok(
  $$ insert into storage.objects (bucket_id, name, owner_id)
     values ('media', '20000000-0000-4000-8000-00000000000a/30000000-0000-4000-8000-000000000001/0.webp',
             'a0000000-0000-4000-8000-000000000001') $$,
  'an editor can upload media under their own channel''s ID'
);
select throws_ok(
  $$ insert into storage.objects (bucket_id, name, owner_id)
     values ('media', '20000000-0000-4000-8000-00000000000b/30000000-0000-4000-8000-000000000001/0.webp',
             'a0000000-0000-4000-8000-000000000001') $$,
  '42501', null, 'an editor cannot upload media under another workspace''s channel'
);
select throws_ok(
  $$ insert into storage.objects (bucket_id, name, owner_id)
     values ('media', 'loose-file.webp', 'a0000000-0000-4000-8000-000000000001') $$,
  '42501', null, 'media paths must start with a channel ID'
);

select set_config('request.jwt.claims',
  '{"sub":"c0000000-0000-4000-8000-000000000001","role":"authenticated","is_anonymous":true}', true);
select throws_ok(
  $$ insert into storage.objects (bucket_id, name, owner_id)
     values ('media', '20000000-0000-4000-8000-00000000000a/x/0.webp', 'c0000000-0000-4000-8000-000000000001') $$,
  '42501', null, 'a guest cannot upload media'
);
reset role;

-- ---------------------------------------------------------------------------
-- Scheduled publisher
-- ---------------------------------------------------------------------------
insert into public.posts (id, channel_id, format, status) values
  ('30000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-00000000000a', 'photo', 'draft');
insert into public.post_media (post_id, position, kind, storage_path, width, height, alt_text, status) values
  ('30000000-0000-4000-8000-000000000001', 0, 'image', 'x/0.webp', 1080, 1080, 'A quiet lake', 'ready');
update public.posts set status = 'scheduled', publish_at = now() + interval '10 minutes'
where id = '30000000-0000-4000-8000-000000000001';

select private.publish_due_posts();
select is(
  (select status::text from public.posts where id = '30000000-0000-4000-8000-000000000001'),
  'scheduled', 'the scheduling job leaves a post whose time has not come'
);

update public.posts set publish_at = now() - interval '1 minute'
where id = '30000000-0000-4000-8000-000000000001';
select is(private.publish_due_posts(), 1, 'the scheduling job publishes one due post');
select is(
  (select status::text from public.posts where id = '30000000-0000-4000-8000-000000000001'),
  'published', 'the post is live once its time passes'
);

select * from finish();
rollback;
