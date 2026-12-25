-- JISR v1.0 - Run this entire file in Supabase SQL Editor.
create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  role text not null default 'student' check (role in ('student','admin')),
  created_at timestamptz not null default now()
);

create table if not exists public.opportunities (
  id uuid primary key default gen_random_uuid(),
  external_id text unique,
  title text not null,
  organization text not null,
  description text,
  opportunity_type text not null check (opportunity_type in ('job','internship')),
  work_mode text not null default 'unspecified' check (work_mode in ('remote','onsite','hybrid','unspecified')),
  country text,
  city text,
  source_name text not null,
  source_url text not null,
  apply_url text,
  published_at timestamptz,
  deadline timestamptz,
  employment_type text,
  experience_level text,
  eligibility text,
  status text not null default 'pending' check (status in ('pending','published','expired','rejected')),
  verified_at timestamptz,
  verification_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists opportunities_status_date_idx on public.opportunities(status, published_at desc);
create index if not exists opportunities_type_mode_idx on public.opportunities(opportunity_type, work_mode);
create index if not exists opportunities_country_idx on public.opportunities(country);

create table if not exists public.saved_opportunities (
  user_id uuid not null references auth.users(id) on delete cascade,
  opportunity_id uuid not null references public.opportunities(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, opportunity_id)
);

create table if not exists public.applications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  opportunity_id uuid not null references public.opportunities(id) on delete cascade,
  status text not null default 'interested' check (status in ('interested','applied','interview','rejected','accepted')),
  notes text,
  created_at timestamptz not null default now(),
  unique(user_id, opportunity_id)
);

-- Create profile automatically for each new account.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles(id, full_name)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name',''))
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute procedure public.handle_new_user();

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;

alter table public.profiles enable row level security;
alter table public.opportunities enable row level security;
alter table public.saved_opportunities enable row level security;
alter table public.applications enable row level security;

create policy "profiles read own" on public.profiles for select to authenticated using (id = auth.uid() or public.is_admin());
create policy "profiles update own" on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid() and role = 'student');

create policy "published opportunities public read" on public.opportunities for select to anon, authenticated using (status = 'published' or public.is_admin());
create policy "admins manage opportunities" on public.opportunities for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy "users read own saved" on public.saved_opportunities for select to authenticated using (user_id = auth.uid());
create policy "users save own" on public.saved_opportunities for insert to authenticated with check (user_id = auth.uid());
create policy "users unsave own" on public.saved_opportunities for delete to authenticated using (user_id = auth.uid());

create policy "users manage own applications" on public.applications for all to authenticated
using (user_id = auth.uid()) with check (user_id = auth.uid());

-- IMPORTANT: after creating your account, replace the email below and run this once
-- to grant admin access. Never expose the service role key in the browser.
-- update public.profiles set role = 'admin'
-- where id = (select id from auth.users where email = 'YOUR_EMAIL_HERE');
