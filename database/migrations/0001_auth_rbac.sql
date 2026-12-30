-- Migration: 0001_auth_rbac.sql
-- Purpose: Core Auth, RBAC profiles, registration codes (hashed), and audit logs with strict RLS.
-- Per master.md §4.2, §5, and §6.

-- Enable pgcrypto for gen_random_uuid() and digest()
create extension if not exists pgcrypto;

-- Roles enum
do $$
begin
  if not exists (select 1 from pg_type where typname = 'user_role') then
    create type public.user_role as enum ('admin', 'principal', 'teacher', 'student');
  end if;
end $$;

-- Shared updated_at trigger function
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = timezone('utc', now());
  return new;
end;
$$;

-- 1. profiles (maps 1:1 with auth.users)
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null check (char_length(trim(full_name)) >= 2),
  email text not null unique,
  role public.user_role not null default 'student',
  phone text,
  avatar_key text,
  is_active boolean not null default true,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_profiles_role on public.profiles (role);
create index if not exists idx_profiles_is_active on public.profiles (is_active);

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- 2. student_profiles
create table if not exists public.student_profiles (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null unique references public.profiles (id) on delete cascade,
  student_number text unique,
  gender text check (gender in ('L', 'P')),
  birth_date date,
  current_enrollment_id uuid,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

drop trigger if exists trg_student_profiles_updated_at on public.student_profiles;
create trigger trg_student_profiles_updated_at
  before update on public.student_profiles
  for each row execute function public.set_updated_at();

-- 3. teacher_profiles
create table if not exists public.teacher_profiles (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null unique references public.profiles (id) on delete cascade,
  employee_number text unique,
  gender text check (gender in ('L', 'P')),
  birth_date date,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

drop trigger if exists trg_teacher_profiles_updated_at on public.teacher_profiles;
create trigger trg_teacher_profiles_updated_at
  before update on public.teacher_profiles
  for each row execute function public.set_updated_at();

-- 4. registration_codes (hashed codes only — never plaintext)
create table if not exists public.registration_codes (
  id uuid primary key default gen_random_uuid(),
  role public.user_role not null check (role in ('teacher', 'student')),
  code_hash text not null unique,
  description text,
  valid_from timestamptz not null default timezone('utc', now()),
  valid_to timestamptz,
  usage_limit integer check (usage_limit is null or usage_limit > 0),
  used_count integer not null default 0 check (used_count >= 0),
  active boolean not null default true,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_registration_codes_active on public.registration_codes (active, valid_to);

drop trigger if exists trg_registration_codes_updated_at on public.registration_codes;
create trigger trg_registration_codes_updated_at
  before update on public.registration_codes
  for each row execute function public.set_updated_at();

-- 5. audit_logs (never store plaintext passwords or secrets in metadata)
create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles (id) on delete set null,
  action text not null,
  entity text not null,
  entity_id text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_audit_logs_actor on public.audit_logs (actor_id);
create index if not exists idx_audit_logs_entity on public.audit_logs (entity, created_at desc);

-- Helper function: read role from profiles table (never from JWT user_metadata)
create or replace function public.current_user_role()
returns public.user_role
language sql
stable
security definer
set search_path = public
as $$
  select role
  from public.profiles
  where id = auth.uid() and is_active = true
  limit 1;
$$;

revoke all on function public.current_user_role() from public;
grant execute on function public.current_user_role() to authenticated;

-- Trigger: auto-create profile row on auth.users signup.
-- Always defaults role to 'student'. Elevated roles ('teacher', 'admin') MUST be
-- assigned server-side (via service role API after validating a hashed registration code)
-- or by an authorized admin. Never trust raw_user_meta_data->>'role'.
create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_full_name text;
begin
  v_full_name := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
    split_part(coalesce(new.email, 'user'), '@', 1)
  );

  insert into public.profiles (id, full_name, email, role, is_active)
  values (new.id, v_full_name, new.email, 'student', true)
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_auth_user();

-- Guard: prevent non-admin users from escalating their own role or is_active flag
create or replace function public.prevent_role_self_escalation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null and public.current_user_role() <> 'admin' then
    if new.role is distinct from old.role then
      raise exception 'Tidak diizinkan mengubah role sendiri.';
    end if;
    if new.is_active is distinct from old.is_active then
      raise exception 'Tidak diizinkan mengubah status aktif akun sendiri.';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_prevent_role_self_escalation on public.profiles;
create trigger trg_prevent_role_self_escalation
  before update on public.profiles
  for each row execute function public.prevent_role_self_escalation();

-- Atomic registration code redemption (server/service_role only)
create or replace function public.redeem_registration_code(p_code_hash text)
returns table (code_id uuid, assigned_role public.user_role)
language plpgsql
security definer
set search_path = public
as $$
begin
  return query
  update public.registration_codes rc
  set used_count = rc.used_count + 1
  where rc.code_hash = p_code_hash
    and rc.active = true
    and rc.valid_from <= timezone('utc', now())
    and (rc.valid_to is null or rc.valid_to >= timezone('utc', now()))
    and (rc.usage_limit is null or rc.used_count < rc.usage_limit)
  returning rc.id, rc.role;
end;
$$;

revoke all on function public.redeem_registration_code(text) from public;
revoke all on function public.redeem_registration_code(text) from anon, authenticated;
grant execute on function public.redeem_registration_code(text) to service_role;

-- =====================================================================
-- Row Level Security (RLS)
-- =====================================================================
alter table public.profiles enable row level security;
alter table public.student_profiles enable row level security;
alter table public.teacher_profiles enable row level security;
alter table public.registration_codes enable row level security;
alter table public.audit_logs enable row level security;

-- profiles policies
drop policy if exists "profiles_select_own_or_admin" on public.profiles;
create policy "profiles_select_own_or_admin"
  on public.profiles for select
  using (id = auth.uid() or public.current_user_role() = 'admin');

drop policy if exists "profiles_update_own_safe_or_admin" on public.profiles;
create policy "profiles_update_own_safe_or_admin"
  on public.profiles for update
  using (id = auth.uid() or public.current_user_role() = 'admin')
  with check (id = auth.uid() or public.current_user_role() = 'admin');

drop policy if exists "profiles_insert_admin_only" on public.profiles;
create policy "profiles_insert_admin_only"
  on public.profiles for insert
  with check (public.current_user_role() = 'admin');

-- student_profiles policies
drop policy if exists "student_profiles_select_own_or_admin" on public.student_profiles;
create policy "student_profiles_select_own_or_admin"
  on public.student_profiles for select
  using (profile_id = auth.uid() or public.current_user_role() = 'admin');

drop policy if exists "student_profiles_modify_admin_only" on public.student_profiles;
create policy "student_profiles_modify_admin_only"
  on public.student_profiles for all
  using (public.current_user_role() = 'admin')
  with check (public.current_user_role() = 'admin');

-- teacher_profiles policies
drop policy if exists "teacher_profiles_select_own_or_admin" on public.teacher_profiles;
create policy "teacher_profiles_select_own_or_admin"
  on public.teacher_profiles for select
  using (profile_id = auth.uid() or public.current_user_role() = 'admin');

drop policy if exists "teacher_profiles_modify_admin_only" on public.teacher_profiles;
create policy "teacher_profiles_modify_admin_only"
  on public.teacher_profiles for all
  using (public.current_user_role() = 'admin')
  with check (public.current_user_role() = 'admin');

-- registration_codes policies (admin only — never exposed to students/teachers/anon)
drop policy if exists "registration_codes_admin_only" on public.registration_codes;
create policy "registration_codes_admin_only"
  on public.registration_codes for all
  using (public.current_user_role() = 'admin')
  with check (public.current_user_role() = 'admin');

-- audit_logs policies (admin read-only; inserts via service_role/admin)
drop policy if exists "audit_logs_select_admin_only" on public.audit_logs;
create policy "audit_logs_select_admin_only"
  on public.audit_logs for select
  using (public.current_user_role() = 'admin');

drop policy if exists "audit_logs_insert_admin_only" on public.audit_logs;
create policy "audit_logs_insert_admin_only"
  on public.audit_logs for insert
  with check (public.current_user_role() = 'admin');
