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
