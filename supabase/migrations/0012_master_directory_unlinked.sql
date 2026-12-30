-- Migration: 0012_master_directory_unlinked.sql
-- Purpose: Allow student_profiles and teacher_profiles to store master data
--          before users register their own personal email/auth account.

-- 1. student_profiles: nullable profile_id + master fields
alter table public.student_profiles
  alter column profile_id drop not null;

alter table public.student_profiles
  add column if not exists full_name text,
  add column if not exists class_group_id uuid references public.class_groups (id) on delete set null;

create index if not exists idx_student_profiles_class_group
  on public.student_profiles (class_group_id);

-- 2. teacher_profiles: nullable profile_id + master fields
alter table public.teacher_profiles
  alter column profile_id drop not null;

alter table public.teacher_profiles
  add column if not exists full_name text,
  add column if not exists role public.user_role not null default 'teacher',
  add column if not exists title text;

-- 3. class_groups: link homeroom teacher to teacher_profiles as well
alter table public.class_groups
  add column if not exists homeroom_teacher_profile_id uuid references public.teacher_profiles (id) on delete set null;
