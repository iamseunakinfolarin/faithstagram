-- Accounts and claiming (docs/product-plan.md, step 1).
--
-- * Personal accounts: a public profile per signed-in (non-guest) user, aged
--   13 or over. The date of birth is kept out of the public table.
-- * Ministry accounts: every channel is either "unclaimed" (set up by
--   Faithstagram from public content) or "claimed" (run by the ministry).
--   The gold badge now means "verified", which is set by Faithstagram only.
-- * Ministry requests: claim a ministry, bring a new ministry, or ask for a
--   ministry's content to be removed. Faithstagram staff review them.
-- * The Faithstagram workspace is the platform workspace. Platform-wide
--   powers (suggestions, topics, the audit log, reviewing requests) now
--   belong to its members only, not to every ministry that joins.

-- ---------------------------------------------------------------------------
-- Platform workspace and platform staff
-- ---------------------------------------------------------------------------
alter table public.workspaces add column is_platform boolean not null default false;
create unique index workspaces_one_platform on public.workspaces (is_platform) where is_platform;
update public.workspaces set is_platform = true where slug = 'faithstagram';

create or replace function private.is_platform_staff()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_signed_in_staff_session() and exists (
    select 1
    from public.workspace_members m
    join public.workspaces w on w.id = m.workspace_id
    where m.user_id = (select auth.uid()) and w.is_platform
  );
$$;

create or replace function private.is_platform_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_signed_in_staff_session() and exists (
    select 1
    from public.workspace_members m
    join public.workspaces w on w.id = m.workspace_id
    where m.user_id = (select auth.uid()) and w.is_platform and m.role = 'admin'
  );
$$;

revoke all on function private.is_platform_staff() from public;
revoke all on function private.is_platform_admin() from public;
grant execute on function private.is_platform_staff() to anon, authenticated;
grant execute on function private.is_platform_admin() to anon, authenticated;

-- Platform-wide tables: Faithstagram staff only.
drop policy "Staff read candidates" on public.candidates;
drop policy "Staff resolve candidates" on public.candidates;
drop policy "Staff delete candidates" on public.candidates;
create policy "Platform staff read candidates" on public.candidates
  for select to authenticated using (private.is_platform_staff());
create policy "Platform staff resolve candidates" on public.candidates
  for update to authenticated using (private.is_platform_staff()) with check (private.is_platform_staff());
create policy "Platform staff delete candidates" on public.candidates
  for delete to authenticated using (private.is_platform_staff());

drop policy "Guests read their suggestions; staff read all" on public.recommendations;
create policy "Guests read their suggestions; platform staff read all" on public.recommendations
  for select to authenticated using (guest_id = (select auth.uid()) or private.is_platform_staff());

drop policy "Staff create topics" on public.topics;
drop policy "Staff edit topics" on public.topics;
drop policy "Admins delete topics" on public.topics;
create policy "Platform staff create topics" on public.topics
  for insert to authenticated with check (private.is_platform_staff());
create policy "Platform staff edit topics" on public.topics
  for update to authenticated using (private.is_platform_staff()) with check (private.is_platform_staff());
create policy "Platform admins delete topics" on public.topics
  for delete to authenticated using (private.is_platform_admin());

drop policy "Admins read the audit log" on public.audit_log;
create policy "Platform admins read the audit log" on public.audit_log
  for select to authenticated using (private.is_platform_admin());

-- Only the platform can mark a workspace as the platform.
create or replace function private.guard_workspace()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.is_platform is distinct from old.is_platform and (select auth.uid()) is not null then
    raise exception 'The platform workspace cannot be changed here.' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function private.guard_workspace() from public, anon, authenticated;
create trigger guard_workspace before update on public.workspaces
  for each row execute function private.guard_workspace();

-- ---------------------------------------------------------------------------
-- Ministry status on channels
-- ---------------------------------------------------------------------------
create type public.ministry_status as enum ('unclaimed', 'claimed');

alter table public.channels
  add column ministry_status public.ministry_status not null default 'claimed',
  add column verified boolean not null default false,
  add column claimed_at timestamptz;

-- Ministries Faithstagram set up from public content start unclaimed.
-- Faithstagram's own channels (Daily Anchor, Testify and so on) stay claimed.
update public.channels
set ministry_status = 'unclaimed'
where handle in (
  'andrewwommack', 'apostleeffa', 'apostleisi', 'joshuaselman', 'benidahosa',
  'bishopbenidahosa', 'bishopoyedepo', 'derekprince', 'dolapolawal', 'drgibbs',
  'jordanpeterson', 'mylesmunroe', 'kathrynkuhlman', 'lawrenceoyor',
  'pojuoyemade', 'stevenfurtick'
);

-- Members may edit their channel, but ownership, claim status and the badge
-- change only through the platform (or the reviewed claim, below).
create or replace function private.guard_channel()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null or private.is_platform_admin()
     or current_setting('faithstagram.reviewing', true) = 'on' then
    return new;
  end if;
  if tg_op = 'INSERT' then
    if new.verified then
      raise exception 'Only Faithstagram can verify a ministry.' using errcode = '42501';
    end if;
    -- A ministry's own new channel is claimed by definition.
    new.ministry_status := 'claimed';
    return new;
  end if;
  if new.workspace_id is distinct from old.workspace_id
     or new.ministry_status is distinct from old.ministry_status
     or new.verified is distinct from old.verified
     or new.claimed_at is distinct from old.claimed_at then
    raise exception 'Ownership, claim status and verification are managed by Faithstagram.' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function private.guard_channel() from public, anon, authenticated;
create trigger guard_channel before insert or update on public.channels
  for each row execute function private.guard_channel();

-- ---------------------------------------------------------------------------
-- Personal profiles
-- ---------------------------------------------------------------------------
create table public.profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  handle text not null unique check (handle ~ '^[a-z0-9_]{3,30}$'),
  display_name text not null check (char_length(btrim(display_name)) between 1 and 50),
  bio text check (char_length(bio) <= 160),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.profiles is 'Public profile of a personal account. Created only through public.create_profile.';

-- Date of birth stays private: used for the 13+ rule and under-18 defaults.
create table private.birth_dates (
  user_id uuid primary key references auth.users (id) on delete cascade,
  born_on date not null
);
revoke all on private.birth_dates from public, anon, authenticated;

alter table public.profiles enable row level security;

create policy "Anyone reads profiles" on public.profiles
  for select to anon, authenticated using (true);

create policy "People edit their own profile" on public.profiles
  for update to authenticated
  using (user_id = (select auth.uid()) and private.is_signed_in_staff_session())
  with check (user_id = (select auth.uid()));

create policy "People delete their own profile" on public.profiles
  for delete to authenticated
  using (user_id = (select auth.uid()));

revoke insert on public.profiles from anon, authenticated;

create trigger set_updated_at before update on public.profiles
  for each row execute function private.set_updated_at();

-- A handle is shared by people and ministries: /c/<handle> and /u/<handle>
-- must never point at two different accounts with the same name.
create or replace function private.check_handle_free()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_table_name = 'profiles' then
    if exists (select 1 from public.channels c where c.handle = new.handle) then
      raise exception 'That handle is taken.' using errcode = '23505';
    end if;
  elsif exists (select 1 from public.profiles p where p.handle = new.handle) then
    raise exception 'That handle is taken.' using errcode = '23505';
  end if;
  return new;
end;
$$;
revoke all on function private.check_handle_free() from public, anon, authenticated;
create trigger check_handle_free before insert or update of handle on public.profiles
  for each row execute function private.check_handle_free();
create trigger check_handle_free before insert or update of handle on public.channels
  for each row execute function private.check_handle_free();

-- Signed-in people (not guests) create their profile here, with their date
-- of birth. Under-13s are refused.
create or replace function public.create_profile(p_handle text, p_display_name text, p_born_on date)
returns public.profiles
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_row public.profiles;
begin
  if not private.is_signed_in_staff_session() then
    raise exception 'Create an account first.' using errcode = '42501';
  end if;
  if p_born_on is null or p_born_on > current_date or p_born_on < date '1900-01-01' then
    raise exception 'Enter your date of birth.' using errcode = '22023';
  end if;
  if p_born_on > (current_date - interval '13 years')::date then
    raise exception 'You need to be 13 or older to create an account.' using errcode = '22023';
  end if;
  if exists (select 1 from public.profiles where user_id = v_uid) then
    raise exception 'You already have a profile.' using errcode = '23505';
  end if;

  insert into public.profiles (user_id, handle, display_name)
  values (v_uid, lower(btrim(p_handle)), btrim(p_display_name))
  returning * into v_row;

  insert into private.birth_dates (user_id, born_on) values (v_uid, p_born_on)
  on conflict (user_id) do update set born_on = excluded.born_on;

  return v_row;
end;
$$;
revoke all on function public.create_profile(text, text, date) from public, anon;
grant execute on function public.create_profile(text, text, date) to authenticated;

-- Under 18, for the safety defaults in docs/product-plan.md.
create or replace function private.is_minor(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select b.born_on > (current_date - interval '18 years')::date from private.birth_dates b where b.user_id = p_user),
    true
  );
$$;
revoke all on function private.is_minor(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Ministry requests: claim, new ministry, removal
-- ---------------------------------------------------------------------------
create type public.ministry_request_kind as enum ('claim', 'new_ministry', 'removal');
create type public.ministry_request_status as enum ('pending', 'approved', 'rejected');

create table public.ministry_requests (
  id uuid primary key default gen_random_uuid(),
  kind public.ministry_request_kind not null,
  status public.ministry_request_status not null default 'pending',
  requester_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  requester_email text,
  channel_id uuid references public.channels (id) on delete cascade,
  ministry_name text not null check (char_length(btrim(ministry_name)) between 1 and 80),
  proposed_handle text check (proposed_handle ~ '^[a-z0-9_]{2,30}$'),
  website text check (website is null or website ~* '^https?://[^\s]+$'),
  contact_name text not null check (char_length(btrim(contact_name)) between 1 and 80),
  contact_role text not null check (char_length(btrim(contact_role)) between 1 and 80),
  evidence text check (char_length(evidence) <= 2000),
  verification_code text not null default upper(substr(md5(gen_random_uuid()::text), 1, 8)),
  review_note text check (char_length(review_note) <= 1000),
  reviewed_by uuid references auth.users (id) on delete set null,
  reviewed_at timestamptz,
  result_channel_id uuid references public.channels (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint ministry_request_target check (
    (kind = 'new_ministry' and channel_id is null and proposed_handle is not null)
    or (kind in ('claim', 'removal') and channel_id is not null)
  )
);
comment on table public.ministry_requests is 'Claims, new-ministry applications and removal requests. Reviewed by Faithstagram staff through public.review_ministry_request.';

create index ministry_requests_status on public.ministry_requests (status, created_at);
create index ministry_requests_requester on public.ministry_requests (requester_id);
create index ministry_requests_channel on public.ministry_requests (channel_id);
create unique index ministry_requests_one_pending
  on public.ministry_requests (requester_id, kind, coalesce(channel_id, '00000000-0000-0000-0000-000000000000'::uuid))
  where status = 'pending';

alter table public.ministry_requests enable row level security;

-- New requests come from signed-in people (not guests), for themselves, and a
-- claim only for a ministry that is still unclaimed.
create or replace function private.can_request(p_kind public.ministry_request_kind, p_channel uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_signed_in_staff_session()
    and exists (select 1 from public.profiles p where p.user_id = (select auth.uid()))
    and case p_kind
      when 'new_ministry' then true
      when 'claim' then exists (
        select 1 from public.channels c where c.id = p_channel and c.status = 'active' and c.ministry_status = 'unclaimed')
      when 'removal' then exists (
        select 1 from public.channels c where c.id = p_channel and c.status = 'active' and c.ministry_status = 'unclaimed')
    end;
$$;
revoke all on function private.can_request(public.ministry_request_kind, uuid) from public;
grant execute on function private.can_request(public.ministry_request_kind, uuid) to authenticated;

create policy "People send requests for themselves" on public.ministry_requests
  for insert to authenticated
  with check (
    requester_id = (select auth.uid())
    and status = 'pending'
    and reviewed_by is null and reviewed_at is null and review_note is null and result_channel_id is null
    and private.can_request(kind, channel_id)
  );

create policy "People read their requests; platform staff read all" on public.ministry_requests
  for select to authenticated
  using (requester_id = (select auth.uid()) or private.is_platform_staff());

create policy "People withdraw their pending requests" on public.ministry_requests
  for delete to authenticated
  using (requester_id = (select auth.uid()) and status = 'pending');

-- The requester's account email is recorded by the database, not the form,
-- so reviewers can trust it (for example, an address at the ministry's domain).
create or replace function private.stamp_ministry_request()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.requester_email := (select u.email from auth.users u where u.id = new.requester_id);
  if new.proposed_handle is not null then
    new.proposed_handle := lower(new.proposed_handle);
  end if;
  return new;
end;
$$;
revoke all on function private.stamp_ministry_request() from public, anon, authenticated;
create trigger stamp_ministry_request before insert on public.ministry_requests
  for each row execute function private.stamp_ministry_request();

create trigger set_updated_at before update on public.ministry_requests
  for each row execute function private.set_updated_at();
create trigger audit after update or delete on public.ministry_requests
  for each row execute function private.audit();

-- Faithstagram admins approve or reject a request. Approving:
--   claim        -> the ministry gets its own workspace with the requester as
--                   admin; the channel moves there and becomes claimed.
--   new_ministry -> a new workspace and channel, claimed, requester as admin.
--   removal      -> the channel is hidden.
create or replace function public.review_ministry_request(p_id uuid, p_approve boolean, p_note text default null)
returns public.ministry_requests
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.ministry_requests;
  v_ws uuid;
  v_channel uuid;
  v_slug text;
begin
  if not private.is_platform_admin() then
    raise exception 'Only Faithstagram admins review ministry requests.' using errcode = '42501';
  end if;

  select * into r from public.ministry_requests where id = p_id for update;
  if not found then
    raise exception 'Request not found.' using errcode = 'P0002';
  end if;
  if r.status <> 'pending' then
    raise exception 'This request has already been reviewed.' using errcode = '22023';
  end if;

  if not p_approve then
    update public.ministry_requests
    set status = 'rejected', review_note = nullif(btrim(p_note), ''), reviewed_by = (select auth.uid()), reviewed_at = now()
    where id = p_id returning * into r;
    return r;
  end if;

  perform set_config('faithstagram.reviewing', 'on', true);

  if r.kind = 'removal' then
    update public.channels set status = 'hidden' where id = r.channel_id;
    v_channel := r.channel_id;
  else
    if r.kind = 'claim' then
      select c.handle into v_slug from public.channels c where c.id = r.channel_id and c.ministry_status = 'unclaimed' for update;
      if not found then
        raise exception 'This ministry has already been claimed.' using errcode = '22023';
      end if;
    else
      v_slug := r.proposed_handle;
    end if;

    v_slug := left(regexp_replace(replace(v_slug, '_', '-'), '[^a-z0-9-]', '', 'g'), 32);
    if char_length(v_slug) < 2 then v_slug := 'ministry'; end if;
    while exists (select 1 from public.workspaces w where w.slug = v_slug) loop
      v_slug := left(v_slug, 32) || '-' || substr(md5(gen_random_uuid()::text), 1, 4);
    end loop;

    insert into public.workspaces (slug, name) values (v_slug, left(btrim(r.ministry_name), 80))
    returning id into v_ws;
    insert into public.workspace_members (workspace_id, user_id, role) values (v_ws, r.requester_id, 'admin');

    if r.kind = 'claim' then
      update public.channels
      set workspace_id = v_ws, ministry_status = 'claimed', claimed_at = now()
      where id = r.channel_id;
      v_channel := r.channel_id;
      -- Any other pending claims on this ministry can no longer succeed.
      update public.ministry_requests
      set status = 'rejected', review_note = 'Another claim for this ministry was approved.',
          reviewed_by = (select auth.uid()), reviewed_at = now()
      where channel_id = r.channel_id and status = 'pending' and id <> r.id and kind in ('claim', 'removal');
    else
      insert into public.channels (workspace_id, kind, handle, name, ministry_status, claimed_at)
      values (v_ws, 'original', r.proposed_handle, left(btrim(r.ministry_name), 60), 'claimed', now())
      returning id into v_channel;
    end if;
  end if;

  update public.ministry_requests
  set status = 'approved', review_note = nullif(btrim(p_note), ''), reviewed_by = (select auth.uid()),
      reviewed_at = now(), result_channel_id = v_channel
  where id = p_id returning * into r;

  perform set_config('faithstagram.reviewing', 'off', true);
  return r;
end;
$$;
revoke all on function public.review_ministry_request(uuid, boolean, text) from public, anon;
grant execute on function public.review_ministry_request(uuid, boolean, text) to authenticated;

-- Faithstagram admins set or clear the verified badge.
create or replace function public.set_channel_verified(p_channel uuid, p_verified boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_platform_admin() then
    raise exception 'Only Faithstagram admins verify ministries.' using errcode = '42501';
  end if;
  update public.channels set verified = p_verified where id = p_channel;
end;
$$;
revoke all on function public.set_channel_verified(uuid, boolean) from public, anon;
grant execute on function public.set_channel_verified(uuid, boolean) to authenticated;

-- ---------------------------------------------------------------------------
-- Delete my account (required by the App Store; useful on the web too)
-- ---------------------------------------------------------------------------
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then
    raise exception 'Sign in first.' using errcode = '42501';
  end if;
  if exists (
    select 1 from public.workspace_members m
    where m.user_id = v_uid and m.role = 'admin'
      and not exists (
        select 1 from public.workspace_members o
        where o.workspace_id = m.workspace_id and o.role = 'admin' and o.user_id <> v_uid)
  ) then
    raise exception 'You are the only admin of a ministry. Add another admin in Studio before deleting your account.' using errcode = '23514';
  end if;
  delete from auth.users where id = v_uid;
end;
$$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
