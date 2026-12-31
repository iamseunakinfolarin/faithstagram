-- Schema guards: all 25 tables exist, every table has row-level security,
-- and security definer helpers stay out of the exposed schema.
begin;
create extension if not exists pgtap with schema extensions;

select plan(5);

select tables_are(
  'public',
  array[
    'workspaces', 'workspace_members', 'channels', 'posts', 'post_media', 'stories',
    'topics', 'post_topics', 'scripture', 'likes', 'saves', 'shares', 'follows',
    'story_views', 'candidates', 'recommendations', 'reports', 'audit_log',
    'profiles', 'ministry_requests',
    'person_follows', 'user_blocks', 'community_posts', 'community_reactions', 'community_reports'
  ],
  'public has exactly the 25 expected tables'
);

select is(
  (select count(*)::int from pg_tables where schemaname = 'public' and not rowsecurity),
  0,
  'every public table has row-level security turned on'
);

select is(
  (select count(*)::int
   from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.prosecdef),
  0,
  'no security definer functions in the public schema'
);

select is(
  (select count(*)::int
   from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname in ('public', 'private')
     and not exists (
       select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%'
     )
     and p.prokind = 'f'),
  0,
  'every function pins its search_path'
);

select is(
  (select count(*)::int from public.channels
   where kind = 'original' and stories_per_day = 3
     and handle in ('dailyanchor', 'morningaltar', 'kingdombuilders', 'bestill', 'testify', 'wordin60', 'grateful')),
  7,
  'the seven Original channels are seeded with stories_per_day = 3'
);

select * from finish();
rollback;
