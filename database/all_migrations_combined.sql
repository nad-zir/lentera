-- ====================================================================
-- FILE: 0001_auth_rbac.sql
-- ====================================================================
-- Migration: 0001_auth_rbac.sql
-- Purpose: Core Auth, RBAC profiles, registration codes (hashed), and audit logs with strict RLS.
-- Per master.md Â§4.2, Â§5, and Â§6.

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

-- 4. registration_codes (hashed codes only â€” never plaintext)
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

-- registration_codes policies (admin only â€” never exposed to students/teachers/anon)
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


-- ====================================================================
-- FILE: 0002_master_data.sql
-- ====================================================================
-- Migration: 0002_master_data.sql
-- Purpose: Master Data tables (school_settings, academic_years, semesters, grade_levels,
--          class_groups, enrollments, subjects, teaching_assignments, import_jobs) + RLS.
-- Depends on: 0001_auth_rbac.sql

-- 1. school_settings (singleton-style school identity)
create table if not exists public.school_settings (
  id uuid primary key default gen_random_uuid(),
  school_name text not null check (char_length(trim(school_name)) >= 2),
  npsn text,
  address text,
  email text,
  phone text,
  principal_name text,
  tagline text,
  updated_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

drop trigger if exists trg_school_settings_updated_at on public.school_settings;
create trigger trg_school_settings_updated_at
  before update on public.school_settings
  for each row execute function public.set_updated_at();

-- 2. academic_years
create table if not exists public.academic_years (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  start_date date not null,
  end_date date not null,
  is_active boolean not null default false,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  check (end_date >= start_date)
);

drop trigger if exists trg_academic_years_updated_at on public.academic_years;
create trigger trg_academic_years_updated_at
  before update on public.academic_years
  for each row execute function public.set_updated_at();

-- 3. semesters (only 1 active semester at a time)
create table if not exists public.semesters (
  id uuid primary key default gen_random_uuid(),
  academic_year_id uuid not null references public.academic_years (id) on delete cascade,
  name text not null check (name in ('Ganjil', 'Genap')),
  start_date date not null,
  end_date date not null,
  is_active boolean not null default false,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (academic_year_id, name),
  check (end_date >= start_date)
);

create unique index if not exists idx_semesters_single_active
  on public.semesters (is_active)
  where is_active = true;

drop trigger if exists trg_semesters_updated_at on public.semesters;
create trigger trg_semesters_updated_at
  before update on public.semesters
  for each row execute function public.set_updated_at();

-- 4. grade_levels
create table if not exists public.grade_levels (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  label text not null,
  sequence integer not null default 1,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

-- 5. class_groups (rombel)
create table if not exists public.class_groups (
  id uuid primary key default gen_random_uuid(),
  grade_level_id uuid not null references public.grade_levels (id) on delete restrict,
  academic_year_id uuid not null references public.academic_years (id) on delete cascade,
  name text not null,
  homeroom_teacher_id uuid references public.profiles (id) on delete set null,
  is_active boolean not null default true,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (academic_year_id, name)
);

create index if not exists idx_class_groups_homeroom on public.class_groups (homeroom_teacher_id);

drop trigger if exists trg_class_groups_updated_at on public.class_groups;
create trigger trg_class_groups_updated_at
  before update on public.class_groups
  for each row execute function public.set_updated_at();

-- 6. enrollments (student -> class_group membership & movement history)
create table if not exists public.enrollments (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles (id) on delete cascade,
  class_group_id uuid not null references public.class_groups (id) on delete cascade,
  academic_year_id uuid not null references public.academic_years (id) on delete cascade,
  status text not null default 'active' check (status in ('active', 'moved', 'graduated', 'inactive')),
  start_date date not null default current_date,
  end_date date,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_enrollments_student on public.enrollments (student_id, status);
create index if not exists idx_enrollments_class on public.enrollments (class_group_id, status);

drop trigger if exists trg_enrollments_updated_at on public.enrollments;
create trigger trg_enrollments_updated_at
  before update on public.enrollments
  for each row execute function public.set_updated_at();

-- 7. subjects (katalog mata pelajaran)
create table if not exists public.subjects (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  description text,
  is_active boolean not null default true,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

drop trigger if exists trg_subjects_updated_at on public.subjects;
create trigger trg_subjects_updated_at
  before update on public.subjects
  for each row execute function public.set_updated_at();

-- 8. teaching_assignments (guru -> mapel -> rombel)
create table if not exists public.teaching_assignments (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.profiles (id) on delete cascade,
  subject_id uuid not null references public.subjects (id) on delete cascade,
  class_group_id uuid not null references public.class_groups (id) on delete cascade,
  academic_year_id uuid not null references public.academic_years (id) on delete cascade,
  is_active boolean not null default true,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (teacher_id, subject_id, class_group_id, academic_year_id)
);

create index if not exists idx_teaching_assignments_teacher on public.teaching_assignments (teacher_id, is_active);

drop trigger if exists trg_teaching_assignments_updated_at on public.teaching_assignments;
create trigger trg_teaching_assignments_updated_at
  before update on public.teaching_assignments
  for each row execute function public.set_updated_at();

-- 9. import_jobs (audit & error summary for bulk imports)
create table if not exists public.import_jobs (
  id uuid primary key default gen_random_uuid(),
  target_type text not null check (target_type in ('students', 'teachers', 'classes', 'subjects')),
  uploaded_key text,
  status text not null check (status in ('previewed', 'committed', 'failed')),
  summary jsonb not null default '{}'::jsonb,
  errors jsonb not null default '[]'::jsonb,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default timezone('utc', now())
);

-- =====================================================================
-- Row Level Security (RLS)
-- =====================================================================
alter table public.school_settings enable row level security;
alter table public.academic_years enable row level security;
alter table public.semesters enable row level security;
alter table public.grade_levels enable row level security;
alter table public.class_groups enable row level security;
alter table public.enrollments enable row level security;
alter table public.subjects enable row level security;
alter table public.teaching_assignments enable row level security;
alter table public.import_jobs enable row level security;

-- Public-authenticated read + admin write for reference master tables
drop policy if exists "school_settings_select_authenticated" on public.school_settings;
create policy "school_settings_select_authenticated"
  on public.school_settings for select
  to authenticated
  using (true);

drop policy if exists "school_settings_admin_write" on public.school_settings;
create policy "school_settings_admin_write"
  on public.school_settings for all
  using (public.current_user_role() = 'admin')
  with check (public.current_user_role() = 'admin');

drop policy if exists "academic_years_select_authenticated" on public.academic_years;
create policy "academic_years_select_authenticated"
  on public.academic_years for select
  to authenticated
  using (true);

drop policy if exists "academic_years_admin_write" on public.academic_years;
create policy "academic_years_admin_write"
  on public.academic_years for all
  using (public.current_user_role() = 'admin')
  with check (public.current_user_role() = 'admin');

drop policy if exists "semesters_select_authenticated" on public.semesters;
create policy "semesters_select_authenticated"
  on public.semesters for select
  to authenticated
  using (true);

drop policy if exists "semesters_admin_write" on public.semesters;
create policy "semesters_admin_write"
  on public.semesters for all
  using (public.current_user_role() = 'admin')
  with check (public.current_user_role() = 'admin');

drop policy if exists "grade_levels_select_authenticated" on public.grade_levels;
create policy "grade_levels_select_authenticated"
  on public.grade_levels for select
  to authenticated
  using (true);

drop policy if exists "grade_levels_admin_write" on public.grade_levels;
create policy "grade_levels_admin_write"
  on public.grade_levels for all
  using (public.current_user_role() = 'admin')
  with check (public.current_user_role() = 'admin');

drop policy if exists "subjects_select_authenticated" on public.subjects;
create policy "subjects_select_authenticated"
  on public.subjects for select
  to authenticated
  using (true);

drop policy if exists "subjects_admin_write" on public.subjects;
create policy "subjects_admin_write"
  on public.subjects for all
  using (public.current_user_role() = 'admin')
  with check (public.current_user_role() = 'admin');

-- class_groups: admin full, teacher assigned/homeroom read, student enrolled read
drop policy if exists "class_groups_select_scoped" on public.class_groups;
create policy "class_groups_select_scoped"
  on public.class_groups for select
  using (
    public.current_user_role() = 'admin'
    or homeroom_teacher_id = auth.uid()
    or exists (
      select 1 from public.teaching_assignments ta
      where ta.class_group_id = class_groups.id
        and ta.teacher_id = auth.uid()
        and ta.is_active = true
    )
    or exists (
      select 1 from public.enrollments e
      where e.class_group_id = class_groups.id
        and e.student_id = auth.uid()
        and e.status = 'active'
    )
  );

drop policy if exists "class_groups_admin_write" on public.class_groups;
create policy "class_groups_admin_write"
  on public.class_groups for all
  using (public.current_user_role() = 'admin')
  with check (public.current_user_role() = 'admin');

-- enrollments: admin full, student own read, homeroom teacher limited update/read
drop policy if exists "enrollments_select_scoped" on public.enrollments;
create policy "enrollments_select_scoped"
  on public.enrollments for select
  using (
    public.current_user_role() = 'admin'
    or student_id = auth.uid()
    or exists (
      select 1 from public.class_groups cg
      where cg.id = enrollments.class_group_id
        and cg.homeroom_teacher_id = auth.uid()
    )
    or exists (
      select 1 from public.teaching_assignments ta
      where ta.class_group_id = enrollments.class_group_id
        and ta.teacher_id = auth.uid()
        and ta.is_active = true
    )
  );

drop policy if exists "enrollments_admin_or_homeroom_write" on public.enrollments;
create policy "enrollments_admin_or_homeroom_write"
  on public.enrollments for all
  using (
    public.current_user_role() = 'admin'
    or exists (
      select 1 from public.class_groups cg
      where cg.id = enrollments.class_group_id
        and cg.homeroom_teacher_id = auth.uid()
    )
  )
  with check (
    public.current_user_role() = 'admin'
    or exists (
      select 1 from public.class_groups cg
      where cg.id = enrollments.class_group_id
        and cg.homeroom_teacher_id = auth.uid()
    )
  );

-- teaching_assignments: admin full, teacher own read
drop policy if exists "teaching_assignments_select_scoped" on public.teaching_assignments;
create policy "teaching_assignments_select_scoped"
  on public.teaching_assignments for select
  using (
    public.current_user_role() = 'admin'
    or teacher_id = auth.uid()
  );

drop policy if exists "teaching_assignments_admin_write" on public.teaching_assignments;
create policy "teaching_assignments_admin_write"
  on public.teaching_assignments for all
  using (public.current_user_role() = 'admin')
  with check (public.current_user_role() = 'admin');

-- import_jobs: admin only
drop policy if exists "import_jobs_admin_only" on public.import_jobs;
create policy "import_jobs_admin_only"
  on public.import_jobs for all
  using (public.current_user_role() = 'admin')
  with check (public.current_user_role() = 'admin');


-- ====================================================================
-- FILE: 0003_chapters_objectives.sql
-- ====================================================================
-- Migration: 0003_chapters_objectives.sql
-- Purpose: Pembelajaran BAB (chapters) & Tujuan Pembelajaran / TP (learning_objectives)
--          with 1-3 TP constraint, archiving support, and strict RLS.
-- Depends on: 0001_auth_rbac.sql, 0002_master_data.sql

-- 1. chapters (BAB Pembelajaran)
create table if not exists public.chapters (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references public.subjects (id) on delete restrict,
  teacher_id uuid not null references public.profiles (id) on delete cascade,
  title text not null check (char_length(trim(title)) >= 3),
  description text,
  sequence integer not null default 1 check (sequence >= 1),
  status text not null default 'draft' check (status in ('draft', 'published', 'archived')),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_chapters_subject_teacher on public.chapters (subject_id, teacher_id, sequence);
create index if not exists idx_chapters_status on public.chapters (status);

drop trigger if exists trg_chapters_updated_at on public.chapters;
create trigger trg_chapters_updated_at
  before update on public.chapters
  for each row execute function public.set_updated_at();

-- 2. learning_objectives (Tujuan Pembelajaran: 1-3 per BAB)
create table if not exists public.learning_objectives (
  id uuid primary key default gen_random_uuid(),
  chapter_id uuid not null references public.chapters (id) on delete cascade,
  description text not null check (char_length(trim(description)) >= 5),
  sequence integer not null check (sequence between 1 and 3),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (chapter_id, sequence)
);

create index if not exists idx_learning_objectives_chapter on public.learning_objectives (chapter_id, sequence);

drop trigger if exists trg_learning_objectives_updated_at on public.learning_objectives;
create trigger trg_learning_objectives_updated_at
  before update on public.learning_objectives
  for each row execute function public.set_updated_at();

-- Enforce max 3 TP per chapter at database level
create or replace function public.enforce_max_three_objectives()
returns trigger
language plpgsql
as $$
declare
  v_count integer;
begin
  select count(*) into v_count
  from public.learning_objectives
  where chapter_id = new.chapter_id;

  if v_count >= 3 then
    raise exception 'Setiap BAB maksimal memiliki 3 Tujuan Pembelajaran (TP).';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_enforce_max_three_objectives on public.learning_objectives;
create trigger trg_enforce_max_three_objectives
  before insert on public.learning_objectives
  for each row execute function public.enforce_max_three_objectives();

-- =====================================================================
-- Row Level Security (RLS)
-- =====================================================================
alter table public.chapters enable row level security;
alter table public.learning_objectives enable row level security;

-- Helper: check if teacher is assigned to subject
create or replace function public.teacher_teaches_subject(p_subject_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.teaching_assignments ta
    where ta.teacher_id = auth.uid()
      and ta.subject_id = p_subject_id
      and ta.is_active = true
  );
$$;

revoke all on function public.teacher_teaches_subject(uuid) from public;
grant execute on function public.teacher_teaches_subject(uuid) to authenticated;

-- chapters RLS
drop policy if exists "chapters_select_scoped" on public.chapters;
create policy "chapters_select_scoped"
  on public.chapters for select
  using (
    public.current_user_role() = 'admin'
    or (teacher_id = auth.uid() and public.teacher_teaches_subject(subject_id))
  );

drop policy if exists "chapters_insert_teacher_assigned" on public.chapters;
create policy "chapters_insert_teacher_assigned"
  on public.chapters for insert
  with check (
    public.current_user_role() = 'admin'
    or (
      public.current_user_role() = 'teacher'
      and teacher_id = auth.uid()
      and public.teacher_teaches_subject(subject_id)
    )
  );

drop policy if exists "chapters_update_teacher_own" on public.chapters;
create policy "chapters_update_teacher_own"
  on public.chapters for update
  using (
    public.current_user_role() = 'admin'
    or (
      public.current_user_role() = 'teacher'
      and teacher_id = auth.uid()
      and public.teacher_teaches_subject(subject_id)
    )
  )
  with check (
    public.current_user_role() = 'admin'
    or (
      public.current_user_role() = 'teacher'
      and teacher_id = auth.uid()
      and public.teacher_teaches_subject(subject_id)
    )
  );

-- learning_objectives RLS
drop policy if exists "objectives_select_scoped" on public.learning_objectives;
create policy "objectives_select_scoped"
  on public.learning_objectives for select
  using (
    public.current_user_role() = 'admin'
    or exists (
      select 1 from public.chapters c
      where c.id = learning_objectives.chapter_id
        and c.teacher_id = auth.uid()
        and public.teacher_teaches_subject(c.subject_id)
    )
  );

drop policy if exists "objectives_modify_teacher_own" on public.learning_objectives;
create policy "objectives_modify_teacher_own"
  on public.learning_objectives for all
  using (
    public.current_user_role() = 'admin'
    or exists (
      select 1 from public.chapters c
      where c.id = learning_objectives.chapter_id
        and c.teacher_id = auth.uid()
        and public.teacher_teaches_subject(c.subject_id)
    )
  )
  with check (
    public.current_user_role() = 'admin'
    or exists (
      select 1 from public.chapters c
      where c.id = learning_objectives.chapter_id
        and c.teacher_id = auth.uid()
        and public.teacher_teaches_subject(c.subject_id)
    )
  );


-- ====================================================================
-- FILE: 0004_materials_schedules.sql
-- ====================================================================
-- Migration: 0004_materials_schedules.sql
-- Purpose: Learning materials, automatic BAB TP snapshots, attachments (PDF/image/YouTube),
--          and lesson schedules with strict student release-time & enrollment RLS.
-- Depends on: 0001_auth_rbac.sql, 0002_master_data.sql, 0003_chapters_objectives.sql

-- 1. learning_materials
create table if not exists public.learning_materials (
  id uuid primary key default gen_random_uuid(),
  chapter_id uuid not null references public.chapters (id) on delete restrict,
  teacher_id uuid not null references public.profiles (id) on delete cascade,
  title text not null check (char_length(trim(title)) >= 3),
  content text not null default '',
  release_at timestamptz not null default timezone('utc', now()),
  status text not null default 'draft' check (status in ('draft', 'scheduled', 'published')),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_learning_materials_chapter on public.learning_materials (chapter_id);
create index if not exists idx_learning_materials_status_release on public.learning_materials (status, release_at);

drop trigger if exists trg_learning_materials_updated_at on public.learning_materials;
create trigger trg_learning_materials_updated_at
  before update on public.learning_materials
  for each row execute function public.set_updated_at();

-- 2. material_objectives (automatically links all TPs from the parent chapter)
create table if not exists public.material_objectives (
  id uuid primary key default gen_random_uuid(),
  material_id uuid not null references public.learning_materials (id) on delete cascade,
  objective_id uuid not null references public.learning_objectives (id) on delete cascade,
  created_at timestamptz not null default timezone('utc', now()),
  unique (material_id, objective_id)
);

-- Trigger: auto-link all learning_objectives from chapter_id when material is inserted
create or replace function public.link_chapter_objectives_to_material()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.material_objectives (material_id, objective_id)
  select new.id, lo.id
  from public.learning_objectives lo
  where lo.chapter_id = new.chapter_id
  on conflict (material_id, objective_id) do nothing;

  return new;
end;
$$;

drop trigger if exists trg_link_chapter_objectives_to_material on public.learning_materials;
create trigger trg_link_chapter_objectives_to_material
  after insert on public.learning_materials
  for each row execute function public.link_chapter_objectives_to_material();

-- 3. material_attachments (PDF, image, or validated YouTube URL)
create table if not exists public.material_attachments (
  id uuid primary key default gen_random_uuid(),
  material_id uuid not null references public.learning_materials (id) on delete cascade,
  attachment_type text not null check (attachment_type in ('pdf', 'word', 'excel', 'powerpoint', 'image', 'youtube')),
  title text not null,
  object_key text,
  external_url text,
  mime_type text,
  file_size_bytes bigint,
  created_at timestamptz not null default timezone('utc', now()),
  check (
    (attachment_type = 'youtube' and external_url is not null)
    or (attachment_type in ('pdf', 'word', 'excel', 'powerpoint', 'image') and (object_key is not null or external_url is not null))
  )
);

create index if not exists idx_material_attachments_material on public.material_attachments (material_id);

-- 4. lesson_schedules (meeting_no + class_group_id + start_at/end_at)
create table if not exists public.lesson_schedules (
  id uuid primary key default gen_random_uuid(),
  material_id uuid not null references public.learning_materials (id) on delete cascade,
  class_group_id uuid not null references public.class_groups (id) on delete cascade,
  meeting_no integer not null default 1 check (meeting_no >= 1),
  start_at timestamptz not null,
  end_at timestamptz not null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (material_id, class_group_id),
  check (end_at >= start_at)
);

create index if not exists idx_lesson_schedules_class on public.lesson_schedules (class_group_id, start_at);

drop trigger if exists trg_lesson_schedules_updated_at on public.lesson_schedules;
create trigger trg_lesson_schedules_updated_at
  before update on public.lesson_schedules
  for each row execute function public.set_updated_at();

-- =====================================================================
-- Row Level Security (RLS)
-- =====================================================================
alter table public.learning_materials enable row level security;
alter table public.material_objectives enable row level security;
alter table public.material_attachments enable row level security;
alter table public.lesson_schedules enable row level security;

-- Helper: can current student access a given material?
create or replace function public.student_can_access_material(p_material_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.learning_materials lm
    join public.lesson_schedules ls on ls.material_id = lm.id
    join public.enrollments e on e.class_group_id = ls.class_group_id
    where lm.id = p_material_id
      and lm.status = 'published'
      and lm.release_at <= timezone('utc', now())
      and e.student_id = auth.uid()
      and e.status = 'active'
  );
$$;

revoke all on function public.student_can_access_material(uuid) from public;
grant execute on function public.student_can_access_material(uuid) to authenticated;

-- learning_materials RLS
drop policy if exists "materials_select_scoped" on public.learning_materials;
create policy "materials_select_scoped"
  on public.learning_materials for select
  using (
    public.current_user_role() = 'admin'
    or teacher_id = auth.uid()
    or (
      public.current_user_role() = 'student'
      and public.student_can_access_material(id)
    )
  );

drop policy if exists "materials_modify_teacher_own" on public.learning_materials;
create policy "materials_modify_teacher_own"
  on public.learning_materials for all
  using (
    public.current_user_role() = 'admin'
    or (public.current_user_role() = 'teacher' and teacher_id = auth.uid())
  )
  with check (
    public.current_user_role() = 'admin'
    or (public.current_user_role() = 'teacher' and teacher_id = auth.uid())
  );

-- material_objectives RLS
drop policy if exists "material_objectives_select_scoped" on public.material_objectives;
create policy "material_objectives_select_scoped"
  on public.material_objectives for select
  using (
    public.current_user_role() = 'admin'
    or exists (
      select 1 from public.learning_materials lm
      where lm.id = material_objectives.material_id
        and (lm.teacher_id = auth.uid() or public.student_can_access_material(lm.id))
    )
  );

drop policy if exists "material_objectives_modify_teacher" on public.material_objectives;
create policy "material_objectives_modify_teacher"
  on public.material_objectives for all
  using (
    public.current_user_role() = 'admin'
    or exists (
      select 1 from public.learning_materials lm
      where lm.id = material_objectives.material_id and lm.teacher_id = auth.uid()
    )
  )
  with check (
    public.current_user_role() = 'admin'
    or exists (
      select 1 from public.learning_materials lm
      where lm.id = material_objectives.material_id and lm.teacher_id = auth.uid()
    )
  );

-- material_attachments RLS
drop policy if exists "material_attachments_select_scoped" on public.material_attachments;
create policy "material_attachments_select_scoped"
  on public.material_attachments for select
  using (
    public.current_user_role() = 'admin'
    or exists (
      select 1 from public.learning_materials lm
      where lm.id = material_attachments.material_id
        and (lm.teacher_id = auth.uid() or public.student_can_access_material(lm.id))
    )
  );

drop policy if exists "material_attachments_modify_teacher" on public.material_attachments;
create policy "material_attachments_modify_teacher"
  on public.material_attachments for all
  using (
    public.current_user_role() = 'admin'
    or exists (
      select 1 from public.learning_materials lm
      where lm.id = material_attachments.material_id and lm.teacher_id = auth.uid()
    )
  )
  with check (
    public.current_user_role() = 'admin'
    or exists (
      select 1 from public.learning_materials lm
      where lm.id = material_attachments.material_id and lm.teacher_id = auth.uid()
    )
  );

-- lesson_schedules RLS
drop policy if exists "lesson_schedules_select_scoped" on public.lesson_schedules;
create policy "lesson_schedules_select_scoped"
  on public.lesson_schedules for select
  using (
    public.current_user_role() = 'admin'
    or exists (
      select 1 from public.learning_materials lm
      where lm.id = lesson_schedules.material_id
        and (lm.teacher_id = auth.uid() or public.student_can_access_material(lm.id))
    )
  );

drop policy if exists "lesson_schedules_modify_teacher" on public.lesson_schedules;
create policy "lesson_schedules_modify_teacher"
  on public.lesson_schedules for all
  using (
    public.current_user_role() = 'admin'
    or exists (
      select 1 from public.learning_materials lm
      where lm.id = lesson_schedules.material_id and lm.teacher_id = auth.uid()
    )
  )
  with check (
    public.current_user_role() = 'admin'
    or exists (
      select 1 from public.learning_materials lm
      where lm.id = lesson_schedules.material_id and lm.teacher_id = auth.uid()
    )
  );


-- ====================================================================
-- FILE: 0005_assessments.sql
-- ====================================================================
-- Milestone 6: Asesmen (Tugas Harian, Sumatif BAB, UTS, UAS, 4 Tipe Soal, Target & Attempt)

create table if not exists public.assessments (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.profiles(id) on delete cascade,
  chapter_id uuid references public.chapters(id) on delete set null,
  title text not null,
  description text not null default '',
  assessment_type text not null check (assessment_type in ('daily', 'chapter_summative', 'midterm', 'final')),
  shuffle_questions boolean not null default false,
  due_at timestamptz not null,
  status text not null default 'draft' check (status in ('draft', 'published', 'closed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.assessment_targets (
  id uuid primary key default gen_random_uuid(),
  assessment_id uuid not null references public.assessments(id) on delete cascade,
  class_group_id uuid not null references public.class_groups(id) on delete cascade,
  subject_id uuid not null references public.subjects(id) on delete cascade,
  unique (assessment_id, class_group_id, subject_id)
);

create table if not exists public.assessment_questions (
  id uuid primary key default gen_random_uuid(),
  assessment_id uuid not null references public.assessments(id) on delete cascade,
  sequence integer not null check (sequence >= 1),
  question_type text not null check (question_type in ('multiple_choice', 'short_answer', 'essay', 'custom')),
  prompt text not null,
  options jsonb not null default '[]'::jsonb,
  answer_key text,
  rubric text,
  max_score numeric(6,2) not null check (max_score > 0),
  created_at timestamptz not null default now(),
  unique (assessment_id, sequence)
);

create table if not exists public.assessment_attempts (
  id uuid primary key default gen_random_uuid(),
  assessment_id uuid not null references public.assessments(id) on delete cascade,
  student_id uuid not null references public.profiles(id) on delete cascade,
  started_at timestamptz not null default now(),
  submitted_at timestamptz,
  status text not null default 'in_progress' check (status in ('in_progress', 'submitted', 'graded')),
  auto_score numeric(6,2) not null default 0,
  final_score numeric(6,2),
  feedback text,
  answers jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  unique (assessment_id, student_id)
);

alter table public.assessments enable row level security;
alter table public.assessment_targets enable row level security;
alter table public.assessment_questions enable row level security;
alter table public.assessment_attempts enable row level security;

create or replace function public.student_can_access_assessment(p_assessment_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.assessments a
    join public.assessment_targets t on t.assessment_id = a.id
    join public.enrollments e on e.class_group_id = t.class_group_id
    where a.id = p_assessment_id
      and a.status in ('published', 'closed')
      and e.student_id = auth.uid()
      and e.status = 'active'
  );
$$;

drop policy if exists "assessments_teacher_manage" on public.assessments;
create policy "assessments_teacher_manage" on public.assessments
  for all using (
    public.current_user_role() = 'admin'
    or (public.current_user_role() = 'teacher' and teacher_id = auth.uid())
  )
  with check (
    public.current_user_role() = 'admin'
    or (public.current_user_role() = 'teacher' and teacher_id = auth.uid())
  );

drop policy if exists "assessments_student_read" on public.assessments;
create policy "assessments_student_read" on public.assessments
  for select using (
    public.current_user_role() = 'student'
    and public.student_can_access_assessment(id)
  );

drop policy if exists "assessment_targets_manage" on public.assessment_targets;
create policy "assessment_targets_manage" on public.assessment_targets
  for all using (
    exists (
      select 1 from public.assessments a
      where a.id = assessment_id
        and (public.current_user_role() = 'admin' or a.teacher_id = auth.uid())
    )
  );

drop policy if exists "assessment_targets_student_read" on public.assessment_targets;
create policy "assessment_targets_student_read" on public.assessment_targets
  for select using (public.student_can_access_assessment(assessment_id));

drop policy if exists "assessment_questions_manage" on public.assessment_questions;
create policy "assessment_questions_manage" on public.assessment_questions
  for all using (
    exists (
      select 1 from public.assessments a
      where a.id = assessment_id
        and (public.current_user_role() = 'admin' or a.teacher_id = auth.uid())
    )
  );

drop policy if exists "assessment_questions_student_read" on public.assessment_questions;
create policy "assessment_questions_student_read" on public.assessment_questions
  for select using (public.student_can_access_assessment(assessment_id));

drop policy if exists "assessment_attempts_student_own" on public.assessment_attempts;
create policy "assessment_attempts_student_own" on public.assessment_attempts
  for all using (
    public.current_user_role() = 'student'
    and student_id = auth.uid()
    and public.student_can_access_assessment(assessment_id)
  )
  with check (
    public.current_user_role() = 'student'
    and student_id = auth.uid()
    and public.student_can_access_assessment(assessment_id)
  );

drop policy if exists "assessment_attempts_teacher_read_grade" on public.assessment_attempts;
create policy "assessment_attempts_teacher_read_grade" on public.assessment_attempts
  for all using (
    exists (
      select 1 from public.assessments a
      where a.id = assessment_id
        and (public.current_user_role() = 'admin' or a.teacher_id = auth.uid())
    )
  );


-- ====================================================================
-- FILE: 0006_meetings.sql
-- ====================================================================
-- Milestone 7: Pertemuan (Tatap Muka, Zoom, Google Meet, URL Manual, Target Peserta, Asia/Jakarta)

create table if not exists public.meetings (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  description text not null default '',
  platform text not null check (platform in ('offline', 'zoom', 'google_meet', 'manual_url')),
  meeting_url text,
  location text,
  start_at timestamptz not null,
  end_at timestamptz not null,
  timezone text not null default 'Asia/Jakarta',
  target_type text not null check (target_type in ('all_users', 'class_group', 'specific_teacher', 'specific_student')),
  target_value text,
  status text not null default 'scheduled' check (status in ('scheduled', 'live', 'completed', 'cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_at > start_at)
);

alter table public.meetings enable row level security;

drop policy if exists "meetings_admin_teacher_manage" on public.meetings;
create policy "meetings_admin_teacher_manage" on public.meetings
  for all using (
    public.current_user_role() = 'admin'
    or (public.current_user_role() = 'teacher' and creator_id = auth.uid())
  )
  with check (
    public.current_user_role() = 'admin'
    or (public.current_user_role() = 'teacher' and creator_id = auth.uid())
  );

drop policy if exists "meetings_participant_read" on public.meetings;
create policy "meetings_participant_read" on public.meetings
  for select using (
    status <> 'cancelled'
    and (
      target_type = 'all_users'
      or (target_type = 'specific_teacher' and target_value = auth.uid()::text)
      or (target_type = 'specific_student' and target_value = auth.uid()::text)
      or (
        target_type = 'class_group'
        and exists (
          select 1 from public.enrollments e
          where e.student_id = auth.uid()
            and e.status = 'active'
            and e.class_group_id::text = target_value
        )
      )
    )
  );


-- ====================================================================
-- FILE: 0007_grades_report_cards.sql
-- ====================================================================
-- Milestone 8: Nilai & Rapor (Grades & Report Cards with Scoped RLS)

create table if not exists public.grades (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles(id) on delete cascade,
  subject_id uuid not null references public.subjects(id) on delete cascade,
  class_group_id uuid not null references public.class_groups(id) on delete cascade,
  academic_year_id uuid references public.academic_years(id) on delete set null,
  semester_id uuid references public.semesters(id) on delete set null,
  assessment_id uuid references public.assessments(id) on delete set null,
  task_score numeric(5, 2) not null default 0 check (task_score >= 0 and task_score <= 100),
  midterm_score numeric(5, 2) not null default 0 check (midterm_score >= 0 and midterm_score <= 100),
  final_exam_score numeric(5, 2) not null default 0 check (final_exam_score >= 0 and final_exam_score <= 100),
  final_score numeric(5, 2) not null default 0 check (final_score >= 0 and final_score <= 100),
  predicate text not null default 'C',
  notes text not null default '',
  finalized_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (student_id, subject_id, class_group_id, semester_id)
);

create index if not exists idx_grades_student on public.grades(student_id);
create index if not exists idx_grades_subject_class on public.grades(subject_id, class_group_id);

create table if not exists public.report_cards (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles(id) on delete cascade,
  class_group_id uuid not null references public.class_groups(id) on delete cascade,
  academic_year_id uuid references public.academic_years(id) on delete set null,
  semester_id uuid references public.semesters(id) on delete set null,
  status text not null default 'draft' check (status in ('draft', 'published')),
  homeroom_note text not null default '',
  published_at timestamptz,
  published_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (student_id, class_group_id, semester_id)
);

create index if not exists idx_report_cards_student on public.report_cards(student_id);

create table if not exists public.report_card_items (
  id uuid primary key default gen_random_uuid(),
  report_card_id uuid not null references public.report_cards(id) on delete cascade,
  subject_id uuid not null references public.subjects(id) on delete cascade,
  final_score numeric(5, 2) not null default 0 check (final_score >= 0 and final_score <= 100),
  predicate text not null default 'C',
  achievement text not null default '',
  note text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (report_card_id, subject_id)
);

alter table public.grades enable row level security;
alter table public.report_cards enable row level security;
alter table public.report_card_items enable row level security;

-- Admin: full access
drop policy if exists "grades_admin_all" on public.grades;
create policy "grades_admin_all" on public.grades
  for all using (public.current_user_role() = 'admin')
  with check (public.current_user_role() = 'admin');

drop policy if exists "report_cards_admin_all" on public.report_cards;
create policy "report_cards_admin_all" on public.report_cards
  for all using (public.current_user_role() = 'admin')
  with check (public.current_user_role() = 'admin');

drop policy if exists "report_card_items_admin_all" on public.report_card_items;
create policy "report_card_items_admin_all" on public.report_card_items
  for all using (public.current_user_role() = 'admin')
  with check (public.current_user_role() = 'admin');

-- Teacher: manage grades only for assigned subject + class_group
drop policy if exists "grades_teacher_manage_assigned" on public.grades;
create policy "grades_teacher_manage_assigned" on public.grades
  for all using (
    public.current_user_role() = 'teacher'
    and exists (
      select 1 from public.teaching_assignments ta
      where ta.teacher_id = auth.uid()
        and ta.subject_id = grades.subject_id
        and ta.class_group_id = grades.class_group_id
    )
  )
  with check (
    public.current_user_role() = 'teacher'
    and exists (
      select 1 from public.teaching_assignments ta
      where ta.teacher_id = auth.uid()
        and ta.subject_id = grades.subject_id
        and ta.class_group_id = grades.class_group_id
    )
  );

drop policy if exists "report_cards_teacher_read" on public.report_cards;
create policy "report_cards_teacher_read" on public.report_cards
  for select using (
    public.current_user_role() = 'teacher'
    and exists (
      select 1 from public.teaching_assignments ta
      where ta.teacher_id = auth.uid()
        and ta.class_group_id = report_cards.class_group_id
    )
  );

drop policy if exists "report_card_items_teacher_read" on public.report_card_items;
create policy "report_card_items_teacher_read" on public.report_card_items
  for select using (
    public.current_user_role() = 'teacher'
    and exists (
      select 1 from public.report_cards rc
      join public.teaching_assignments ta on ta.class_group_id = rc.class_group_id
      where rc.id = report_card_items.report_card_id
        and ta.teacher_id = auth.uid()
        and ta.subject_id = report_card_items.subject_id
    )
  );

-- Student: read-only own grades & published report cards
drop policy if exists "grades_student_read_own" on public.grades;
create policy "grades_student_read_own" on public.grades
  for select using (
    public.current_user_role() = 'student'
    and student_id = auth.uid()
  );

drop policy if exists "report_cards_student_read_published" on public.report_cards;
create policy "report_cards_student_read_published" on public.report_cards
  for select using (
    public.current_user_role() = 'student'
    and student_id = auth.uid()
    and status = 'published'
  );

drop policy if exists "report_card_items_student_read_published" on public.report_card_items;
create policy "report_card_items_student_read_published" on public.report_card_items
  for select using (
    public.current_user_role() = 'student'
    and exists (
      select 1 from public.report_cards rc
      where rc.id = report_card_items.report_card_id
        and rc.student_id = auth.uid()
        and rc.status = 'published'
    )
  );


-- ====================================================================
-- FILE: 0008_ai_generator.sql
-- ====================================================================
-- Milestone 9: AI Generator (Google Gemini Multi-Key Management & Draft Audit Logs)

create table if not exists public.ai_provider_keys (
  id uuid primary key default gen_random_uuid(),
  label text not null,
  provider text not null default 'google-gemini' check (provider in ('google-gemini', 'free-ai', 'openai-compatible')),
  api_key_secret text not null default '',
  key_preview text not null,
  base_url text not null default 'https://generativelanguage.googleapis.com/v1beta',
  model_name text not null default 'gemini-2.5-flash',
  priority integer not null default 1 check (priority >= 1),
  is_active boolean not null default true,
  last_status text not null default 'ready' check (last_status in ('ready', 'ok', 'quota_exceeded', 'invalid_key')),
  last_used_at timestamptz,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_ai_provider_keys_priority on public.ai_provider_keys(is_active, priority);

create table if not exists public.ai_generation_logs (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.profiles(id) on delete cascade,
  provider text not null default 'google-gemini',
  model_name text not null,
  feature_type text not null check (feature_type in ('material_draft', 'illustration', 'questions', 'grading_assist')),
  prompt_summary text not null,
  result_preview text not null default '',
  status text not null default 'draft' check (status in ('draft', 'approved', 'rejected')),
  key_label text not null default 'env-default',
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_ai_generation_logs_teacher on public.ai_generation_logs(teacher_id, created_at desc);

alter table public.ai_provider_keys enable row level security;
alter table public.ai_generation_logs enable row level security;

-- Hanya admin yang boleh mengelola API key Google AI Studio
drop policy if exists "ai_provider_keys_admin_only" on public.ai_provider_keys;
create policy "ai_provider_keys_admin_only" on public.ai_provider_keys
  for all using (public.current_user_role() = 'admin')
  with check (public.current_user_role() = 'admin');

-- Guru melihat dan membuat log AI miliknya sendiri; Admin melihat semua log
drop policy if exists "ai_generation_logs_teacher_own" on public.ai_generation_logs;
create policy "ai_generation_logs_teacher_own" on public.ai_generation_logs
  for all using (
    public.current_user_role() = 'admin'
    or (public.current_user_role() = 'teacher' and teacher_id = auth.uid())
  )
  with check (
    public.current_user_role() = 'admin'
    or (public.current_user_role() = 'teacher' and teacher_id = auth.uid())
  );


-- ====================================================================
-- FILE: 0009_branding_r2.sql
-- ====================================================================
-- Milestone 10: Branding & Storage (Cloudflare R2 Overrides with Repository Default Fallback)

create table if not exists public.branding_assets (
  id uuid primary key default gen_random_uuid(),
  asset_type text not null check (asset_type in ('logo', 'login_illustration', 'dashboard_banner')),
  storage_provider text not null default 'cloudflare_r2' check (storage_provider in ('repo_default', 'cloudflare_r2')),
  object_key text not null,
  is_active boolean not null default true,
  version integer not null default 1 check (version >= 1),
  metadata jsonb not null default '{}'::jsonb,
  uploaded_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists idx_branding_assets_one_active_per_type
  on public.branding_assets(asset_type)
  where is_active = true;

alter table public.branding_assets enable row level security;

drop policy if exists "branding_assets_public_read" on public.branding_assets;
create policy "branding_assets_public_read" on public.branding_assets
  for select using (is_active = true or public.current_user_role() = 'admin');

drop policy if exists "branding_assets_admin_manage" on public.branding_assets;
create policy "branding_assets_admin_manage" on public.branding_assets
  for all using (public.current_user_role() = 'admin')
  with check (public.current_user_role() = 'admin');


-- ====================================================================
-- FILE: 0010_backup_hardening.sql
-- ====================================================================
-- Milestone 11: Backup/Restore & Security Hardening

create table if not exists public.backup_jobs (
  id uuid primary key default gen_random_uuid(),
  job_type text not null check (job_type in ('backup', 'restore')),
  object_key text not null,
  schema_version text not null default '1.0',
  checksum_sha256 text not null,
  encryption_alg text not null default 'aes-256-gcm',
  status text not null default 'completed' check (status in ('completed', 'verified', 'failed')),
  manifest jsonb not null default '{}'::jsonb,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists idx_backup_jobs_created_at on public.backup_jobs(created_at desc);

alter table public.backup_jobs enable row level security;

drop policy if exists "backup_jobs_admin_only" on public.backup_jobs;
create policy "backup_jobs_admin_only" on public.backup_jobs
  for all using (public.current_user_role() = 'admin')
  with check (public.current_user_role() = 'admin');

-- Index audit_logs untuk pencarian audit trail yang cepat
create index if not exists idx_audit_logs_actor_created
  on public.audit_logs(actor_id, created_at desc);


-- ====================================================================
-- FILE: 0011_teacher_attendance_principal.sql
-- ====================================================================
-- Milestone 12: Presensi Guru (Selfie + GPS) & Role Kepala Sekolah (principal)

-- Pastikan enum user_role memiliki nilai 'principal' (aman untuk database yang sudah ada)
alter type public.user_role add value if not exists 'principal';

create table if not exists public.teacher_attendance (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.profiles(id) on delete cascade,
  attendance_type text not null check (attendance_type in ('check_in', 'check_out')),
  selfie_data_url text not null,
  latitude double precision not null check (latitude >= -90 and latitude <= 90),
  longitude double precision not null check (longitude >= -180 and longitude <= 180),
  accuracy_meters double precision,
  notes text not null default '',
  recorded_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index if not exists idx_teacher_attendance_teacher_time
  on public.teacher_attendance(teacher_id, recorded_at desc);

alter table public.teacher_attendance enable row level security;

drop policy if exists "teacher_attendance_teacher_own" on public.teacher_attendance;
create policy "teacher_attendance_teacher_own" on public.teacher_attendance
  for all using (
    public.current_user_role()::text = 'teacher'
    and teacher_id = auth.uid()
  )
  with check (
    public.current_user_role()::text = 'teacher'
    and teacher_id = auth.uid()
  );

drop policy if exists "teacher_attendance_admin_principal_read" on public.teacher_attendance;
create policy "teacher_attendance_admin_principal_read" on public.teacher_attendance
  for select using (public.current_user_role()::text in ('admin', 'principal'));

-- Berikan akses baca laporan & nilai untuk Kepala Sekolah (principal)
drop policy if exists "grades_principal_read" on public.grades;
create policy "grades_principal_read" on public.grades
  for select using (public.current_user_role()::text = 'principal');

drop policy if exists "report_cards_principal_read" on public.report_cards;
create policy "report_cards_principal_read" on public.report_cards
  for select using (public.current_user_role()::text = 'principal');


