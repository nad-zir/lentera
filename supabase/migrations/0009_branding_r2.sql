-- Milestone 10: Branding & Storage (Cloudflare R2 Overrides with Repository Default Fallback)

create table if not exists public.branding_assets (
  id uuid primary key default gen_random_uuid(),
  asset_type text not null check (asset_type in ('logo', 'login_illustration', 'dashboard_banner')),
  storage_provider text not null default 'cloudflare_r2' check (storage_provider in ('repo_default', 'cloudflare_r2')),
  object_key text not null,
  is_active boolean not null default true,
  version integer not null default 1 check (version >= 1),
  metadata jsonb not null default '{}'::jsonb,
  uploaded_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists idx_branding_assets_one_active_per_type
  on public.branding_assets(asset_type)
  where is_active = true;

alter table public.branding_assets enable row level security;

drop policy if exists "branding_assets_public_read" on public.branding_assets;
create policy "branding_assets_public_read" on public.branding_assets
  for select using (is_active = true or public.current_user_role() = 'admin');

drop policy if exists "branding_assets_admin_manage" on public.branding_assets;
create policy "branding_assets_admin_manage" on public.branding_assets
  for all using (public.current_user_role() = 'admin')
  with check (public.current_user_role() = 'admin');
