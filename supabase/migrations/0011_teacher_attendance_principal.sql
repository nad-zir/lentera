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
