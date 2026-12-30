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
