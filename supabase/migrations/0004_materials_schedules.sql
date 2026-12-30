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
