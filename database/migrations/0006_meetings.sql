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
