-- Kisan Saathi: provenance-first schema.
-- Apply in Supabase SQL Editor. No public read/write policies are created.

create extension if not exists pgcrypto;

create table if not exists public.data_sources (
  slug text primary key,
  title text not null,
  provider text not null,
  source_url text not null,
  catalog_url text,
  api_url text,
  published_on date,
  source_updated_on date,
  extracted_at timestamptz,
  status text not null default 'identified'
    check (status in ('identified','access_pending','extracted','verified','api_not_provisioned','manual_input_only','provenance_unverified','error')),
  records_extracted bigint,
  data_format text,
  columns_retrieved text[] not null default '{}',
  missing_information text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.source_records (
  id bigint generated always as identity primary key,
  dataset_slug text not null references public.data_sources(slug) on delete cascade,
  record_hash text not null,
  source_record_key text,
  record_json jsonb not null,
  normalized_json jsonb,
  source_published_at timestamptz,
  extracted_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (dataset_slug, record_hash)
);
create index if not exists source_records_dataset_slug_idx on public.source_records(dataset_slug);
create index if not exists source_records_payload_gin_idx on public.source_records using gin(record_json);

-- Soil Health Card inputs belong to a farmer/holding. Store values only when
-- supplied by the farmer or their report; never infer values from a district.
create table if not exists public.soil_reports (
  id uuid primary key default gen_random_uuid(),
  farmer_reference text,
  state text,
  district text,
  block text,
  village text,
  sample_id text,
  sample_date date,
  soil_type text,
  area_ha numeric,
  n_value numeric,
  p_value numeric,
  k_value numeric,
  s_value numeric,
  zn_value numeric,
  fe_value numeric,
  cu_value numeric,
  mn_value numeric,
  b_value numeric,
  ph numeric,
  ec numeric,
  organic_carbon numeric,
  units jsonb not null default '{}'::jsonb,
  source_type text not null default 'farmer_entered'
    check (source_type in ('farmer_entered','soil_health_card_upload','authorized_api')),
  source_url text not null default 'https://soilhealth.dac.gov.in/home',
  created_at timestamptz not null default now()
);

-- API snapshots are optional and should only be populated with approved access.
create table if not exists public.weather_snapshots (
  id bigint generated always as identity primary key,
  provider text not null default 'IMD',
  endpoint text not null,
  location_name text,
  district text,
  state text,
  issued_at timestamptz,
  valid_from timestamptz,
  valid_to timestamptz,
  payload jsonb not null,
  source_url text not null default 'https://mausam.imd.gov.in/',
  fetched_at timestamptz not null default now()
);
create index if not exists weather_snapshots_location_idx on public.weather_snapshots(state, district, fetched_at desc);

-- RLS is enabled. Server-side service-role code bypasses RLS; never expose
-- SUPABASE_SERVICE_ROLE_KEY to the browser.
alter table public.data_sources enable row level security;
alter table public.source_records enable row level security;
alter table public.soil_reports enable row level security;
alter table public.weather_snapshots enable row level security;

-- The application uses the Supabase service-role client only from server-side
-- Next.js routes. Grant that role access explicitly instead of automatically
-- exposing every new public table to anon/authenticated API roles.
grant all privileges on table
  public.data_sources,
  public.source_records,
  public.soil_reports,
  public.weather_snapshots
to service_role;

grant usage, select on all sequences in schema public to service_role;
