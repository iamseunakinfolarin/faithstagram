# Faithstagram

An Instagram-style web app for faith content. Guests scroll without signing up;
staff publish from the Studio at `/studio`.

**Stack:** Next.js 16 (App Router) · React 19 · TypeScript (strict) · Tailwind CSS 4 ·
Supabase (Postgres, Auth, Storage, row-level security) · Vercel.

## Phase 1 (foundation)

- The complete version-one database: 18 tables, row-level security on every table,
  counters kept by triggers, and an audit trail.
- Seed data: the Berean Standard Bible (31,086 verses), nine topics, the
  Faithstagram workspace and seven Original channels.
- Staff sign-in at `/studio/login` (no public sign-up) and a server-protected Studio.
  Channels (list, create, edit, photo upload) works; the other Studio screens come later.
- pgTAP permission tests in `supabase/tests/database`.

## Phase 2 (publishing in the Studio)

- New post for all five formats: photo, carousel (2 to 10 images, one ratio), designed card,
  Reel (Mux video with automatic, editable captions) and curated clip (YouTube, TikTok, Instagram).
- Images are cropped to 4:5 or 1:1 in the browser and stored as 1080 px WebP plus a 360 px
  thumbnail under `media/{channel_id}/{post_id}/`.
- Cards render at 1080 x 1350 with `next/og` (Fraunces and Inter, OFL, in `src/assets/fonts`)
  and are converted to WebP with sharp. The live preview uses the same renderer.
- Queue with drafts, scheduling (shown in your time zone, stored in UTC), publish now,
  unpublish and delete.
- Supabase Cron: `publish-due-posts` every minute, `story-loop-daily` at 00:05 UTC and
  `cron-history-cleanup` daily.
- Stories screen (Next in loop, Choose a post, Remove, daily number) and a Staff screen with
  email invitations.
- The database refuses to schedule or publish a post until its media are complete.

## Setup

```bash
pnpm install
cp .env.example .env.local   # fill in the four values
pnpm dev
```

| Variable | Used in | Value |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | browser and server | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | browser and server | publishable key (`sb_publishable_…`) |
| `SUPABASE_SECRET_KEY` | server only | secret key (`sb_secret_…`), for seed scripts and admin tasks |
| `NEXT_PUBLIC_SITE_URL` | browser and server | the site address, such as the Vercel URL |
| `MUX_TOKEN_ID` | server only | Mux access token ID (Mux Video read and write) |
| `MUX_TOKEN_SECRET` | server only | Mux access token secret |
| `MUX_WEBHOOK_SECRET` | server only | signing secret of the Mux webhook at `/api/webhooks/mux` |
| `YOUTUBE_API_KEY` | server only | Google Cloud key restricted to the YouTube Data API v3 |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | browser | Cloudflare Turnstile site key (public; set as Config, not Secret, in Vercel). The Turnstile secret key goes only in Supabase CAPTCHA settings. |

Guest likes, saves, shares, follows and Story views need **Allow anonymous sign-ins** and **CAPTCHA protection (Cloudflare Turnstile)** turned on in Supabase Authentication.

## Database

Every schema change is a migration in `supabase/migrations`.

```bash
pnpm exec supabase link --project-ref <ref>
pnpm exec supabase db push            # apply migrations
pnpm seed:bible                       # load the Bible (safe to re-run)
pnpm exec supabase gen types typescript --linked > src/lib/database.types.ts
```

### How permissions work

- **Guests** are Supabase anonymous sign-ins (`is_anonymous = true`). They can read live
  content and create, read and delete only their own likes, saves, shares, follows and
  story views. Suggestions go through `public.suggest_clip()`; guests see only their own.
- **Staff** are rows in `workspace_members` (`admin` or `editor`). Editors and admins
  manage their workspace's channels, posts and stories; only admins manage members.
  An anonymous token never counts as staff.
- Membership checks live in `SECURITY DEFINER` helpers in the unexposed `private`
  schema. Each one uses `(select auth.uid())` and never reads `user_metadata`.
- Avatars live in the public `avatars` bucket at `<channel_id>/<file>`. Only that
  channel's staff can upload, replace or delete them.

### Tests

```bash
pnpm test:db     # pgTAP: supabase test db (needs the local stack: supabase start)
pnpm test        # Vitest: Scripture reference and clip link parsers, VTT editing
```

For local Reel testing, forward Mux webhooks with the Mux CLI: `mux webhooks listen --forward-to localhost:3000/api/webhooks/mux`.

To run a test file against a hosted database from the SQL editor (which shows only
the last result set), wrap it first:

```bash
node scripts/tap-wrap.mjs supabase/tests/database/02_permissions.test.sql
```

It still rolls back at the end, so it leaves no data behind.

## First admin

1. In the Supabase dashboard, open Authentication → Users → Add user. Create the user
   with an email and password, and tick auto-confirm.
2. In the SQL editor, run:

   ```sql
   insert into public.workspace_members (workspace_id, user_id, role)
   select w.id, u.id, 'admin'
   from public.workspaces w, auth.users u
   where w.slug = 'faithstagram' and u.email = 'you@example.com';
   ```

3. Sign in at `/studio/login`.
