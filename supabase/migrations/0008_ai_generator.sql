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
