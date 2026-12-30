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
