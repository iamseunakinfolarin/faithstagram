-- Faithstagram version one schema: enums and all 18 tables.
-- Row-level security and policies are added in a later migration, but RLS is
-- switched on here for every table so no table is ever exposed without it.

create schema if not exists private;
revoke all on schema private from public;

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------
create type public.member_role as enum ('admin', 'editor');
create type public.channel_kind as enum ('original', 'curated');
create type public.channel_status as enum ('active', 'hidden');
create type public.post_format as enum ('photo', 'carousel', 'video', 'card', 'clip');
create type public.post_status as enum ('draft', 'scheduled', 'published', 'archived');
create type public.clip_platform as enum ('youtube', 'tiktok', 'instagram');
create type public.media_kind as enum ('image', 'video');
create type public.media_status as enum ('pending', 'processing', 'ready', 'failed');
create type public.story_source as enum ('loop', 'editor');
create type public.candidate_status as enum ('pending', 'approved', 'rejected', 'published');
create type public.report_status as enum ('open', 'resolved', 'dismissed');

-- ---------------------------------------------------------------------------
-- Workspaces and staff
-- ---------------------------------------------------------------------------
create table public.workspaces (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]{2,40}$'),
  name text not null check (char_length(name) between 1 and 80),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.workspace_members (
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role public.member_role not null default 'editor',
  created_at timestamptz not null default now(),
  primary key (workspace_id, user_id)
);
create index workspace_members_user_id_idx on public.workspace_members (user_id);

-- ---------------------------------------------------------------------------
-- Channels
-- ---------------------------------------------------------------------------
create table public.channels (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  kind public.channel_kind not null default 'original',
  handle text not null unique check (handle ~ '^[a-z0-9_]{2,30}$'),
  name text not null check (char_length(name) between 1 and 60),
  bio text check (char_length(bio) <= 300),
  avatar_path text,
  youtube_channel_id text,
  tiktok_handle text,
  instagram_handle text,
  contact_email text check (contact_email is null or contact_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  status public.channel_status not null default 'active',
  stories_per_day smallint not null default 0 check (stories_per_day between 0 and 5),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint curated_channels_have_no_stories check (kind = 'original' or stories_per_day = 0)
);
create index channels_workspace_id_idx on public.channels (workspace_id);

-- ---------------------------------------------------------------------------
-- Posts and media
-- ---------------------------------------------------------------------------
create table public.posts (
  id uuid primary key default gen_random_uuid(),
  channel_id uuid not null references public.channels (id) on delete cascade,
  format public.post_format not null,
  caption text check (char_length(caption) <= 2200),
  status public.post_status not null default 'draft',
  publish_at timestamptz,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  like_count integer not null default 0 check (like_count >= 0),
  share_count integer not null default 0 check (share_count >= 0),
  card jsonb,
  clip_platform public.clip_platform,
  clip_url text,
  clip_external_id text,
  clip_checked_at timestamptz,
  show_in_feed boolean not null default true,
  in_story_loop boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint posts_id_channel_key unique (id, channel_id),
  constraint live_posts_have_publish_time check (status not in ('scheduled', 'published') or publish_at is not null),
  constraint card_posts_have_card check (format <> 'card' or card is not null),
  constraint clip_posts_have_clip check (format <> 'clip' or (clip_platform is not null and clip_url is not null))
);
create index posts_channel_id_idx on public.posts (channel_id);
create index posts_created_by_idx on public.posts (created_by);
create index posts_live_idx on public.posts (publish_at desc) where status = 'published';

create table public.post_media (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts (id) on delete cascade,
  position smallint not null default 0 check (position >= 0),
  kind public.media_kind not null,
  storage_path text,
  provider text,
  provider_asset_id text,
  provider_playback_id text,
  width integer check (width > 0),
  height integer check (height > 0),
  duration_seconds numeric(8, 2) check (duration_seconds >= 0),
  status public.media_status not null default 'pending',
  created_at timestamptz not null default now(),
  constraint post_media_post_position_key unique (post_id, position),
  constraint post_media_id_post_key unique (id, post_id)
);

-- ---------------------------------------------------------------------------
-- Stories (filled by a daily job in Phase 2)
-- ---------------------------------------------------------------------------
create table public.stories (
  id uuid primary key default gen_random_uuid(),
  channel_id uuid not null references public.channels (id) on delete cascade,
  story_date date not null,
  position smallint not null check (position between 1 and 5),
  post_id uuid not null,
  media_id uuid,
  source public.story_source not null default 'loop',
  view_count integer not null default 0 check (view_count >= 0),
  removed_at timestamptz,
  created_at timestamptz not null default now(),
  -- the post must belong to the same channel as the story
  constraint stories_post_fkey foreign key (post_id, channel_id)
    references public.posts (id, channel_id) on delete cascade,
  -- the media item must belong to the story's post
  constraint stories_media_fkey foreign key (media_id, post_id)
    references public.post_media (id, post_id) on delete cascade
);
create unique index stories_one_live_per_slot on public.stories (channel_id, story_date, position)
  where removed_at is null;
create index stories_post_channel_idx on public.stories (post_id, channel_id);
create index stories_media_post_idx on public.stories (media_id, post_id);
create index stories_live_idx on public.stories (story_date desc) where removed_at is null;

-- ---------------------------------------------------------------------------
-- Topics and Scripture
-- ---------------------------------------------------------------------------
create table public.topics (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]{2,40}$'),
  name text not null unique,
  position smallint not null default 0,
  created_at timestamptz not null default now()
);

create table public.post_topics (
  post_id uuid not null references public.posts (id) on delete cascade,
  topic_id uuid not null references public.topics (id) on delete cascade,
  primary key (post_id, topic_id)
);
create index post_topics_topic_id_idx on public.post_topics (topic_id);

create table public.scripture (
  id bigint generated always as identity primary key,
  book text not null,
  book_order smallint not null check (book_order between 1 and 66),
  chapter smallint not null check (chapter > 0),
  verse smallint not null check (verse > 0),
  text text not null,
  constraint scripture_reference_key unique (book, chapter, verse)
);
create index scripture_order_idx on public.scripture (book_order, chapter, verse);

-- ---------------------------------------------------------------------------
-- Guest engagement
-- ---------------------------------------------------------------------------
create table public.likes (
  guest_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  post_id uuid not null references public.posts (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (guest_id, post_id)
);
create index likes_post_id_idx on public.likes (post_id);

create table public.saves (
  guest_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  post_id uuid not null references public.posts (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (guest_id, post_id)
);
create index saves_post_id_idx on public.saves (post_id);

create table public.shares (
  id uuid primary key default gen_random_uuid(),
  guest_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  post_id uuid not null references public.posts (id) on delete cascade,
  target text not null check (target in ('copy_link', 'native', 'whatsapp', 'instagram', 'facebook', 'x', 'sms', 'email', 'other')),
  created_at timestamptz not null default now()
);
create index shares_guest_id_idx on public.shares (guest_id);
create index shares_post_id_idx on public.shares (post_id);

create table public.follows (
  guest_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  channel_id uuid not null references public.channels (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (guest_id, channel_id)
);
create index follows_channel_id_idx on public.follows (channel_id);

create table public.story_views (
  guest_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  story_id uuid not null references public.stories (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (guest_id, story_id)
);
create index story_views_story_id_idx on public.story_views (story_id);

-- ---------------------------------------------------------------------------
-- Suggestions, reports and audit
-- ---------------------------------------------------------------------------
create table public.candidates (
  id uuid primary key default gen_random_uuid(),
  platform public.clip_platform not null,
  url text not null check (char_length(url) <= 2048),
  external_id text not null check (char_length(external_id) <= 200),
  suggest_count integer not null default 0 check (suggest_count >= 0),
  status public.candidate_status not null default 'pending',
  reviewed_by uuid references auth.users (id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint candidates_platform_external_key unique (platform, external_id)
);
create index candidates_reviewed_by_idx on public.candidates (reviewed_by);
create index candidates_status_idx on public.candidates (status, suggest_count desc);

create table public.recommendations (
  id uuid primary key default gen_random_uuid(),
  candidate_id uuid not null references public.candidates (id) on delete cascade,
  guest_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  note text check (char_length(note) <= 500),
  topic_id uuid references public.topics (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint recommendations_guest_candidate_key unique (guest_id, candidate_id)
);
create index recommendations_candidate_id_idx on public.recommendations (candidate_id);
create index recommendations_topic_id_idx on public.recommendations (topic_id);

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts (id) on delete cascade,
  reporter_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  reason text not null check (char_length(reason) between 1 and 500),
  status public.report_status not null default 'open',
  resolved_by uuid references auth.users (id) on delete set null,
  resolved_at timestamptz,
  created_at timestamptz not null default now()
);
create index reports_post_id_idx on public.reports (post_id);
create index reports_reporter_id_idx on public.reports (reporter_id);
create index reports_resolved_by_idx on public.reports (resolved_by);
create index reports_open_idx on public.reports (created_at desc) where status = 'open';

create table public.audit_log (
  id bigint generated always as identity primary key,
  actor uuid references auth.users (id) on delete set null,
  action text not null,
  entity text not null,
  entity_id text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index audit_log_actor_idx on public.audit_log (actor);
create index audit_log_entity_idx on public.audit_log (entity, entity_id);
create index audit_log_created_at_idx on public.audit_log (created_at desc);

-- ---------------------------------------------------------------------------
-- Row-level security on for every table
-- ---------------------------------------------------------------------------
alter table public.workspaces enable row level security;
alter table public.workspace_members enable row level security;
alter table public.channels enable row level security;
alter table public.posts enable row level security;
alter table public.post_media enable row level security;
alter table public.stories enable row level security;
alter table public.topics enable row level security;
alter table public.post_topics enable row level security;
alter table public.scripture enable row level security;
alter table public.likes enable row level security;
alter table public.saves enable row level security;
alter table public.shares enable row level security;
alter table public.follows enable row level security;
alter table public.story_views enable row level security;
alter table public.candidates enable row level security;
alter table public.recommendations enable row level security;
alter table public.reports enable row level security;
alter table public.audit_log enable row level security;
