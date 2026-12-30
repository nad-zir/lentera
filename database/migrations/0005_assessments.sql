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
