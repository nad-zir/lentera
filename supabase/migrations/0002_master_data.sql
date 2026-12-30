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
