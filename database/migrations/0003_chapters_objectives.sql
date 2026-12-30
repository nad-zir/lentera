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
