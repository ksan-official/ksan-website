create extension if not exists "pgcrypto";

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  full_name text,
  avatar_url text,
  school text,
  major text,
  admission_year integer,
  role text not null default 'user' check (role in ('user', 'admin')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Nickname: the public name on posts, comments and the market (docs/membership-policy.md).
-- 2-20 characters, no spaces at either end, no invisible or look-alike blank characters
-- (they let someone copy another member's nickname), and unique ignoring upper/lower case.
alter table public.profiles add column if not exists nickname text;
alter table public.profiles drop constraint if exists profiles_nickname_format;
alter table public.profiles add constraint profiles_nickname_format check (
  nickname is null or (
    char_length(nickname) between 2 and 20
    and nickname = btrim(nickname)
    and nickname is nfc normalized
    and nickname !~ '[[:cntrl:]\u00a0\u00ad\u115f\u1160\u2000-\u200f\u2028-\u202f\u205f-\u206f\u3000\u3164\ufeff\uffa0]'
  )
);
create unique index if not exists profiles_nickname_unique on public.profiles (lower(nickname));

-- Member info asked at signup (docs/membership-policy.md): real name, birth date and status from everyone,
-- and school, major and admission year from students only. Only the member and admins can read profiles.
-- Every column may stay empty, because members who joined before these fields existed have none.
alter table public.profiles add column if not exists birth_date date;
alter table public.profiles add column if not exists member_status text;
alter table public.profiles drop constraint if exists profiles_member_status_check;
alter table public.profiles add constraint profiles_member_status_check check (
  member_status is null or member_status in ('student', 'graduate', 'employee', 'preparing')
);
alter table public.profiles drop constraint if exists profiles_birth_date_range;
alter table public.profiles add constraint profiles_birth_date_range check (
  birth_date is null or birth_date between date '1900-01-01' and current_date
);
-- Outer limits; the signup form checks them too (src/lib/member-info.ts).
alter table public.profiles drop constraint if exists profiles_member_info_limits;
alter table public.profiles add constraint profiles_member_info_limits check (
  char_length(full_name) <= 50
  and char_length(school) <= 100
  and char_length(major) <= 100
  and admission_year between 1950 and 2100
);

-- Identity verification (docs/membership-policy.md): 'unverified' until a member asks, 'pending' while an admin
-- checks their document, 'verified' after a school email code or an approved document.
-- Members cannot change it themselves: profiles has no update policy for members, and /api/profile saves only
-- the fields it lists. Only admins and the server (with its secret key) set it.
alter table public.profiles add column if not exists verification_status text not null default 'unverified';
alter table public.profiles drop constraint if exists profiles_verification_status_check;
alter table public.profiles add constraint profiles_verification_status_check check (
  verification_status in ('unverified', 'pending', 'verified')
);

create table if not exists public.allowed_email_domains (
  domain text primary key,
  enabled boolean not null default true
);

create table if not exists public.guide_posts (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null,
  category text not null default '정착가이드',
  summary text,
  author text,
  notion_url text,
  tags text[] not null default '{}',
  raw_text text not null default '',
  blocks jsonb not null default '[]'::jsonb,
  published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.business_posts (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  company text not null,
  location text,
  employment_type text,
  department text,
  tags text[] not null default '{}',
  deadline date,
  apply_mode text not null default 'email' check (apply_mode in ('email', 'external_link', 'internal_form')),
  apply_target text not null,
  description text not null,
  image_url text,
  image_urls text[] not null default '{}',
  logo_url text,
  company_intro text,
  responsibilities text,
  requirements text,
  featured boolean not null default false,
  featured_order integer not null default 0,
  accent text not null default 'orange' check (accent in ('orange', 'blue', 'dark')),
  published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Existing Supabase projects need additive columns because CREATE TABLE IF NOT EXISTS
-- does not update a table that was created with an earlier schema version.
alter table public.profiles add column if not exists avatar_url text;
alter table public.business_posts add column if not exists department text;
alter table public.business_posts add column if not exists tags text[] not null default '{}';
alter table public.business_posts add column if not exists featured boolean not null default false;
alter table public.business_posts add column if not exists featured_order integer not null default 0;
alter table public.business_posts add column if not exists accent text not null default 'orange';
alter table public.business_posts add column if not exists company_intro text;
alter table public.business_posts add column if not exists responsibilities text;
alter table public.business_posts add column if not exists requirements text;
alter table public.business_posts add column if not exists image_url text;
alter table public.business_posts add column if not exists image_urls text[] not null default '{}';
alter table public.business_posts add column if not exists logo_url text;
alter table public.guide_posts add column if not exists notion_url text;
alter table public.guide_posts alter column raw_text set default '';
create index if not exists business_posts_public_order_idx
  on public.business_posts (published, featured desc, featured_order asc, created_at desc);

create table if not exists public.events (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  starts_at timestamptz not null,
  location text,
  description text not null,
  image_url text,
  image_urls text[] not null default '{}',
  registration_mode text not null default 'internal_form' check (registration_mode in ('google_form', 'external_link', 'internal_form')),
  registration_target text,
  source_id text,
  sponsors jsonb not null default '[]'::jsonb,
  published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.events add column if not exists image_url text;
alter table public.events add column if not exists image_urls text[] not null default '{}';
alter table public.events add column if not exists source_id text;
alter table public.events add column if not exists sponsors jsonb not null default '[]'::jsonb;
create unique index if not exists events_source_id_unique_idx on public.events (source_id) where source_id is not null;

create table if not exists public.applications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  application_type text not null check (application_type in ('business_application', 'event_registration')),
  target_id text not null,
  full_name text not null,
  email text not null,
  school text,
  major text,
  admission_year text,
  message text,
  submitted_at timestamptz not null default now(),
  sheets_sync_status text not null default 'pending' check (sheets_sync_status in ('pending', 'synced', 'failed', 'skipped')),
  sheets_sync_error text
);

create table if not exists public.saved_guides (
  user_id uuid references auth.users(id) on delete cascade,
  guide_slug text not null,
  created_at timestamptz not null default now(),
  primary key (user_id, guide_slug)
);

create table if not exists public.saved_business_posts (
  user_id uuid references auth.users(id) on delete cascade,
  business_post_id uuid references public.business_posts(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, business_post_id)
);

create table if not exists public.saved_business_items (
  user_id uuid references auth.users(id) on delete cascade,
  job_id text not null,
  created_at timestamptz not null default now(),
  primary key (user_id, job_id)
);

insert into public.saved_business_items (user_id, job_id, created_at)
select user_id, business_post_id::text, created_at
from public.saved_business_posts
on conflict (user_id, job_id) do nothing;

create table if not exists public.about_entries (
  id uuid primary key default gen_random_uuid(),
  entry_type text not null check (entry_type in ('executive', 'president', 'team_member', 'sponsor')),
  title text not null,
  subtitle text,
  body text,
  image_url text,
  sponsor_kind text not null default 'sponsor' check (sponsor_kind in ('sponsor', 'partner')),
  benefits text,
  usage_guide text,
  cta_url text,
  sort_order integer not null default 0,
  published boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.about_entries add column if not exists sponsor_kind text not null default 'sponsor';
alter table public.about_entries add column if not exists benefits text;
alter table public.about_entries add column if not exists usage_guide text;
alter table public.about_entries add column if not exists cta_url text;

create table if not exists public.map_spots (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  category text not null check (category in ('cafe', 'food', 'study')),
  city text,
  description text,
  address text,
  neighborhood text,
  latitude double precision not null check (latitude between -90 and 90),
  longitude double precision not null check (longitude between -180 and 180),
  google_maps_url text,
  source_list_url text,
  sort_order integer not null default 0,
  published boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.map_spots add column if not exists city text;

insert into storage.buckets (id, name, public)
values ('profile-photos', 'profile-photos', true)
on conflict (id) do update set public = excluded.public;

insert into storage.buckets (id, name, public)
values ('about-images', 'about-images', true)
on conflict (id) do update set public = excluded.public;

insert into storage.buckets (id, name, public)
values ('business-post-images', 'business-post-images', true)
on conflict (id) do update set public = excluded.public;

insert into storage.buckets (id, name, public)
values ('event-images', 'event-images', true)
on conflict (id) do update set public = excluded.public;

create or replace function public.is_admin()
returns boolean
language sql
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where id = auth.uid()
      and role = 'admin'
  );
$$;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  info jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_status text := nullif(btrim(info ->> 'member_status'), '');
  v_birth_date date;
begin
  -- A birth date that is not a real day (say 2000-02-31) is left empty instead of blocking the signup.
  begin
    v_birth_date := nullif(btrim(info ->> 'birth_date'), '')::date;
  exception when others then
    v_birth_date := null;
  end;

  insert into public.profiles (id, email, full_name, nickname, birth_date, member_status, school, major, admission_year)
  values (
    new.id,
    new.email,
    -- Older signups sent the real name as 'name'.
    coalesce(nullif(btrim(info ->> 'full_name'), ''), nullif(btrim(info ->> 'name'), '')),
    -- The signup form sends the nickname; a bad or taken one makes the whole signup fail.
    nullif(btrim(info ->> 'nickname'), ''),
    v_birth_date,
    v_status,
    -- School details are kept for students only (docs/membership-policy.md).
    case when v_status = 'student' then nullif(btrim(info ->> 'school'), '') end,
    case when v_status = 'student' then nullif(btrim(info ->> 'major'), '') end,
    case
      when v_status = 'student' and (info ->> 'admission_year') ~ '^[0-9]{4}$'
        then (info ->> 'admission_year')::integer
    end
  );
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

alter table public.profiles enable row level security;
alter table public.allowed_email_domains enable row level security;
alter table public.guide_posts enable row level security;
alter table public.business_posts enable row level security;
alter table public.events enable row level security;
alter table public.applications enable row level security;
alter table public.saved_guides enable row level security;
alter table public.saved_business_posts enable row level security;
alter table public.saved_business_items enable row level security;
alter table public.about_entries enable row level security;
alter table public.map_spots enable row level security;

create policy "Users can read their own profile" on public.profiles
  for select using (auth.uid() = id or public.is_admin());

-- Members must not update their profile row directly: this policy let a member set their own role to 'admin'.
-- Profile edits go through /api/profile, which saves only whitelisted fields with the server key.
drop policy if exists "Users can update their own profile" on public.profiles;

create policy "Admins can manage profiles" on public.profiles
  for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "Users can view profile photos" on storage.objects;
create policy "Users can view profile photos" on storage.objects
  for select using (bucket_id = 'profile-photos');

drop policy if exists "Users can upload their own profile photos" on storage.objects;
create policy "Users can upload their own profile photos" on storage.objects
  for insert with check (
    bucket_id = 'profile-photos'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Users can update their own profile photos" on storage.objects;
create policy "Users can update their own profile photos" on storage.objects
  for update using (
    bucket_id = 'profile-photos'
    and (storage.foldername(name))[1] = auth.uid()::text
  ) with check (
    bucket_id = 'profile-photos'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Users can delete their own profile photos" on storage.objects;
create policy "Users can delete their own profile photos" on storage.objects
  for delete using (
    bucket_id = 'profile-photos'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Anyone can view about images" on storage.objects;
create policy "Anyone can view about images" on storage.objects
  for select using (bucket_id = 'about-images');

drop policy if exists "Admins can upload about images" on storage.objects;
create policy "Admins can upload about images" on storage.objects
  for insert with check (
    bucket_id = 'about-images'
    and public.is_admin()
  );

drop policy if exists "Admins can update about images" on storage.objects;
create policy "Admins can update about images" on storage.objects
  for update using (
    bucket_id = 'about-images'
    and public.is_admin()
  ) with check (
    bucket_id = 'about-images'
    and public.is_admin()
  );

drop policy if exists "Admins can delete about images" on storage.objects;
create policy "Admins can delete about images" on storage.objects
  for delete using (
    bucket_id = 'about-images'
    and public.is_admin()
  );

drop policy if exists "Anyone can view business post images" on storage.objects;
create policy "Anyone can view business post images" on storage.objects
  for select using (bucket_id = 'business-post-images');

drop policy if exists "Admins can upload business post images" on storage.objects;
create policy "Admins can upload business post images" on storage.objects
  for insert with check (
    bucket_id = 'business-post-images'
    and public.is_admin()
  );

drop policy if exists "Admins can update business post images" on storage.objects;
create policy "Admins can update business post images" on storage.objects
  for update using (
    bucket_id = 'business-post-images'
    and public.is_admin()
  ) with check (
    bucket_id = 'business-post-images'
    and public.is_admin()
  );

drop policy if exists "Admins can delete business post images" on storage.objects;
create policy "Admins can delete business post images" on storage.objects
  for delete using (
    bucket_id = 'business-post-images'
    and public.is_admin()
  );

drop policy if exists "Anyone can view event images" on storage.objects;
create policy "Anyone can view event images" on storage.objects
  for select using (bucket_id = 'event-images');

drop policy if exists "Admins can upload event images" on storage.objects;
create policy "Admins can upload event images" on storage.objects
  for insert with check (
    bucket_id = 'event-images'
    and public.is_admin()
  );

drop policy if exists "Admins can update event images" on storage.objects;
create policy "Admins can update event images" on storage.objects
  for update using (
    bucket_id = 'event-images'
    and public.is_admin()
  ) with check (
    bucket_id = 'event-images'
    and public.is_admin()
  );

drop policy if exists "Admins can delete event images" on storage.objects;
create policy "Admins can delete event images" on storage.objects
  for delete using (
    bucket_id = 'event-images'
    and public.is_admin()
  );

create policy "Published guide posts are public" on public.guide_posts
  for select using (published = true or public.is_admin());

create policy "Admins manage guide posts" on public.guide_posts
  for all using (public.is_admin()) with check (public.is_admin());

create policy "Published business posts are public" on public.business_posts
  for select using (published = true or public.is_admin());

create policy "Admins manage business posts" on public.business_posts
  for all using (public.is_admin()) with check (public.is_admin());

create policy "Published events are public" on public.events
  for select using (published = true or public.is_admin());

create policy "Admins manage events" on public.events
  for all using (public.is_admin()) with check (public.is_admin());

create policy "Users read own applications" on public.applications
  for select using (auth.uid() = user_id or public.is_admin());

create policy "Admins manage applications" on public.applications
  for all using (public.is_admin()) with check (public.is_admin());

create policy "Users manage saved guides" on public.saved_guides
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "Users manage saved business posts" on public.saved_business_posts
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "Users manage saved business items" on public.saved_business_items
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "Published about entries are public" on public.about_entries
  for select using (published = true or public.is_admin());

create policy "Admins manage about entries" on public.about_entries
  for all using (public.is_admin()) with check (public.is_admin());

create policy "Published map spots are public" on public.map_spots
  for select using (published = true or public.is_admin());

create policy "Admins manage map spots" on public.map_spots
  for all using (public.is_admin()) with check (public.is_admin());

-- School email verification for students (docs/membership-policy.md).
-- The server emails a 6-digit code to the student's school address and keeps only a hash of it.
-- A code lasts 10 minutes and allows 5 tries. A member can ask for one code a minute and 5 a day,
-- and an address gets at most 5 a day. One school email verifies only one account.
-- Members never read or write this table themselves: the server does, with its secret key. Admins can read it.
create table if not exists public.school_email_verifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  email text not null check (email = lower(email) and char_length(email) <= 254),
  code_hash text not null,
  attempts integer not null default 0,
  expires_at timestamptz not null,
  verified_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists school_email_verifications_user_idx
  on public.school_email_verifications (user_id, created_at desc);
create unique index if not exists school_email_verifications_verified_email
  on public.school_email_verifications (email) where verified_at is not null;
alter table public.school_email_verifications enable row level security;
drop policy if exists "Admins can read school email verifications" on public.school_email_verifications;
create policy "Admins can read school email verifications" on public.school_email_verifications
  for select using (public.is_admin());

-- Stores a new code request in one step, so many requests at once cannot get past the limits:
-- one code a minute and 5 a day for each member, 5 a day for each address, and an address that
-- already verified an account cannot be used again. Only the newest request can be checked.
-- Answers 'created', 'email_taken', 'wait' (asked less than a minute ago), or 'daily_limit'.
create or replace function public.start_school_email_code(p_id uuid, p_user_id uuid, p_email text, p_code_hash text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_last timestamptz;
  v_mine integer;
  v_to_address integer;
begin
  -- Requests for the same member, or for the same address, wait here for each other.
  perform pg_advisory_xact_lock(1, hashtext(p_user_id::text));
  perform pg_advisory_xact_lock(2, hashtext(p_email));

  if exists (select 1 from public.school_email_verifications where email = p_email and verified_at is not null) then
    return 'email_taken';
  end if;

  select max(created_at), count(*) into v_last, v_mine
    from public.school_email_verifications
   where user_id = p_user_id and created_at > now() - interval '1 day';
  if v_last > now() - interval '60 seconds' then
    return 'wait';
  end if;

  select count(*) into v_to_address
    from public.school_email_verifications
   where email = p_email and created_at > now() - interval '1 day';
  if v_mine >= 5 or v_to_address >= 5 then
    return 'daily_limit';
  end if;

  -- Requests that never finished are not needed after two days.
  delete from public.school_email_verifications
   where verified_at is null and created_at < now() - interval '2 days';

  insert into public.school_email_verifications (id, user_id, email, code_hash, expires_at)
  values (p_id, p_user_id, p_email, p_code_hash, now() + interval '10 minutes');
  return 'created';
end;
$$;

-- Checks a code against the member's latest request in one step, so many tries at once cannot get past the limit.
-- On a match it marks the member verified. Answers 'verified', 'wrong', 'email_taken', or 'expired'
-- (no code to check: none asked, older than 10 minutes, replaced by a newer one, or 5 tries used).
create or replace function public.check_school_email_code(p_user_id uuid, p_code text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
  v_hash text;
begin
  update public.school_email_verifications
     set attempts = attempts + 1
   where id = (
           select id
             from public.school_email_verifications
            where user_id = p_user_id
              and verified_at is null
            order by created_at desc
            limit 1
         )
     and attempts < 5
     and expires_at > now()
  returning id, code_hash into v_id, v_hash;

  if v_id is null then
    return 'expired';
  end if;

  -- The server stored sha256 of '<request id>:<code>' (src/app/api/verification/school-email/route.ts).
  if v_hash <> encode(sha256(convert_to(v_id::text || ':' || coalesce(p_code, ''), 'UTF8')), 'hex') then
    return 'wrong';
  end if;

  begin
    update public.school_email_verifications set verified_at = now() where id = v_id;
  exception when unique_violation then
    return 'email_taken';
  end;

  update public.profiles
     set verification_status = 'verified', updated_at = now()
   where id = p_user_id;
  return 'verified';
end;
$$;

-- Only the server may call these: they trust the member id they are given.
revoke all on function public.start_school_email_code(uuid, uuid, text, text) from public, anon, authenticated;
grant execute on function public.start_school_email_code(uuid, uuid, text, text) to service_role;
revoke all on function public.check_school_email_code(uuid, text) from public, anon, authenticated;
grant execute on function public.check_school_email_code(uuid, text) to service_role;

-- Document verification for graduates, employees and members preparing to study or work here
-- (docs/membership-policy.md). The member uploads one document (PDF, JPG or PNG, 4 MB at most); an admin
-- compares it with the member's real name and birth date, then approves it or rejects it with a reason.
-- The file sits in a private bucket that only the server opens with its secret key: no storage policies
-- are made for it. Admins see a file through a link that lasts one minute. Once an admin decides, the
-- server deletes the file and keeps only the decision.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('verification-documents', 'verification-documents', false, 4194304, array['application/pdf', 'image/jpeg', 'image/png'])
on conflict (id) do update
  set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create table if not exists public.verification_documents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  -- The member's status when they asked, which decides the document they were asked for.
  member_status text not null check (member_status in ('graduate', 'employee', 'preparing')),
  -- The file in the verification-documents bucket; emptied once the file is deleted.
  file_path text,
  file_type text not null check (file_type in ('application/pdf', 'image/jpeg', 'image/png')),
  file_size integer not null check (file_size between 1 and 4194304),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  -- Shown to the member, so they know what to send next time.
  reject_reason text check (char_length(reject_reason) <= 300),
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
-- One request waits at a time for each member.
create unique index if not exists verification_documents_one_pending
  on public.verification_documents (user_id) where status = 'pending';
create index if not exists verification_documents_status_idx
  on public.verification_documents (status, created_at);
alter table public.verification_documents enable row level security;
-- Members read their own requests (to see a reject reason); admins read all. Only the server writes.
drop policy if exists "Members can read their own document requests" on public.verification_documents;
create policy "Members can read their own document requests" on public.verification_documents
  for select using (auth.uid() = user_id or public.is_admin());

-- Records an uploaded document and marks the member 'pending', in one step.
-- Answers 'submitted', 'verified' (nothing to do), 'pending' (a request is already waiting),
-- or 'not_allowed' (students verify by school email; members without a status cannot send documents yet).
create or replace function public.submit_verification_document(
  p_id uuid, p_user_id uuid, p_file_path text, p_file_type text, p_file_size integer
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_member_status text;
  v_verification text;
begin
  -- Locking the member's row makes two uploads at once wait for each other.
  select member_status, verification_status into v_member_status, v_verification
    from public.profiles
   where id = p_user_id
     for update;

  if v_verification = 'verified' then
    return 'verified';
  end if;
  if v_verification = 'pending' then
    return 'pending';
  end if;
  if v_member_status is null or v_member_status not in ('graduate', 'employee', 'preparing') then
    return 'not_allowed';
  end if;

  insert into public.verification_documents (id, user_id, member_status, file_path, file_type, file_size)
  values (p_id, p_user_id, v_member_status, p_file_path, p_file_type, p_file_size);
  update public.profiles
     set verification_status = 'pending', updated_at = now()
   where id = p_user_id;
  return 'submitted';
end;
$$;

-- An admin's decision on a waiting request, in one step. Approving marks the member verified;
-- rejecting puts them back to unverified with a reason. Answers 'approved', 'rejected',
-- 'not_pending' (already decided or gone), 'not_admin', or 'reason_required'.
create or replace function public.review_verification_document(
  p_id uuid, p_admin_id uuid, p_approve boolean, p_reason text
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_approve boolean := coalesce(p_approve, false);
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_user_id uuid;
begin
  if not exists (select 1 from public.profiles where id = p_admin_id and role = 'admin') then
    return 'not_admin';
  end if;
  if not v_approve and v_reason is null then
    return 'reason_required';
  end if;

  update public.verification_documents
     set status = case when v_approve then 'approved' else 'rejected' end,
         reject_reason = case when v_approve then null else v_reason end,
         reviewed_by = p_admin_id,
         reviewed_at = now()
   where id = p_id
     and status = 'pending'
  returning user_id into v_user_id;

  if v_user_id is null then
    return 'not_pending';
  end if;

  update public.profiles
     set verification_status = case when v_approve then 'verified' else 'unverified' end,
         updated_at = now()
   where id = v_user_id;
  return case when v_approve then 'approved' else 'rejected' end;
end;
$$;

-- Only the server may call these: they trust the member and admin ids they are given.
revoke all on function public.submit_verification_document(uuid, uuid, text, text, integer) from public, anon, authenticated;
grant execute on function public.submit_verification_document(uuid, uuid, text, text, integer) to service_role;
revoke all on function public.review_verification_document(uuid, uuid, boolean, text) from public, anon, authenticated;
grant execute on function public.review_verification_document(uuid, uuid, boolean, text) to service_role;
