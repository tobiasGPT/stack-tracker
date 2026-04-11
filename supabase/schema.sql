-- Stack Tracker — Supabase Schema
-- Run this in the Supabase SQL Editor after creating your project
-- All sensitive fields are stored encrypted (ciphertext + iv in TEXT columns)

-- ============================================
-- PINS (injection logs)
-- ============================================
create table pins (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  date date not null,
  ciphertext text not null,        -- encrypted: { compound, dose, site, notes }
  iv text not null,                -- AES-GCM initialization vector
  created_at timestamptz not null default now()
);

create index pins_user_date_idx on pins(user_id, date desc);
alter table pins enable row level security;

create policy "Users read own pins"
  on pins for select using (auth.uid() = user_id);
create policy "Users insert own pins"
  on pins for insert with check (auth.uid() = user_id);
create policy "Users update own pins"
  on pins for update using (auth.uid() = user_id);
create policy "Users delete own pins"
  on pins for delete using (auth.uid() = user_id);

-- ============================================
-- SYMPTOMS (daily check-ins)
-- ============================================
create table symptoms (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  date date not null,
  ciphertext text not null,        -- encrypted: { scores, bp, notes }
  iv text not null,
  created_at timestamptz not null default now()
);

create index symptoms_user_date_idx on symptoms(user_id, date desc);
alter table symptoms enable row level security;

create policy "Users read own symptoms"
  on symptoms for select using (auth.uid() = user_id);
create policy "Users insert own symptoms"
  on symptoms for insert with check (auth.uid() = user_id);
create policy "Users update own symptoms"
  on symptoms for update using (auth.uid() = user_id);
create policy "Users delete own symptoms"
  on symptoms for delete using (auth.uid() = user_id);

-- ============================================
-- BLOODWORK (lab results)
-- ============================================
create table bloodwork (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  date date not null,
  ciphertext text not null,        -- encrypted: { markers: [{name, value, unit, ref_low, ref_high}], lab_name, notes }
  iv text not null,
  created_at timestamptz not null default now()
);

create index bloodwork_user_date_idx on bloodwork(user_id, date desc);
alter table bloodwork enable row level security;

create policy "Users read own bloodwork"
  on bloodwork for select using (auth.uid() = user_id);
create policy "Users insert own bloodwork"
  on bloodwork for insert with check (auth.uid() = user_id);
create policy "Users update own bloodwork"
  on bloodwork for update using (auth.uid() = user_id);
create policy "Users delete own bloodwork"
  on bloodwork for delete using (auth.uid() = user_id);

-- ============================================
-- BODY METRICS (weight, BF, measurements)
-- ============================================
create table body_metrics (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  date date not null,
  ciphertext text not null,        -- encrypted: { weight, body_fat, waist, chest, arms, rhr, hrv, notes }
  iv text not null,
  created_at timestamptz not null default now()
);

create index body_metrics_user_date_idx on body_metrics(user_id, date desc);
alter table body_metrics enable row level security;

create policy "Users read own body_metrics"
  on body_metrics for select using (auth.uid() = user_id);
create policy "Users insert own body_metrics"
  on body_metrics for insert with check (auth.uid() = user_id);
create policy "Users update own body_metrics"
  on body_metrics for update using (auth.uid() = user_id);
create policy "Users delete own body_metrics"
  on body_metrics for delete using (auth.uid() = user_id);

-- ============================================
-- PROTOCOLS (stack templates / cycles)
-- ============================================
create table protocols (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  ciphertext text not null,        -- encrypted: { name, description, compounds, duration_weeks, start_date, end_date, status }
  iv text not null,
  is_active boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index protocols_user_idx on protocols(user_id, created_at desc);
alter table protocols enable row level security;

create policy "Users read own protocols"
  on protocols for select using (auth.uid() = user_id);
create policy "Users insert own protocols"
  on protocols for insert with check (auth.uid() = user_id);
create policy "Users update own protocols"
  on protocols for update using (auth.uid() = user_id);
create policy "Users delete own protocols"
  on protocols for delete using (auth.uid() = user_id);

-- ============================================
-- PHOTOS metadata (actual files in Storage bucket)
-- ============================================
create table photos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  date date not null,
  storage_path text not null,       -- path in 'photos' storage bucket
  ciphertext text not null,         -- encrypted metadata: { tags, notes, angle, lighting }
  iv text not null,
  created_at timestamptz not null default now()
);

create index photos_user_date_idx on photos(user_id, date desc);
alter table photos enable row level security;

create policy "Users read own photos"
  on photos for select using (auth.uid() = user_id);
create policy "Users insert own photos"
  on photos for insert with check (auth.uid() = user_id);
create policy "Users delete own photos"
  on photos for delete using (auth.uid() = user_id);

-- ============================================
-- USER SETTINGS (key-value)
-- ============================================
create table user_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  salt text not null,              -- PLAINTEXT — salts aren't secret, needed for cross-device login
  ciphertext text not null,        -- encrypted: { cycle_start, units, theme, tz, ... }
  iv text not null,
  updated_at timestamptz not null default now()
);

alter table user_settings enable row level security;

create policy "Users read own settings"
  on user_settings for select using (auth.uid() = user_id);
create policy "Users upsert own settings"
  on user_settings for insert with check (auth.uid() = user_id);
create policy "Users update own settings"
  on user_settings for update using (auth.uid() = user_id);

-- ============================================
-- STORAGE BUCKET for photos
-- ============================================
-- Run this separately in Storage settings, or via SQL:
insert into storage.buckets (id, name, public)
values ('photos', 'photos', false)
on conflict (id) do nothing;

create policy "Users read own photos bucket"
  on storage.objects for select
  using (bucket_id = 'photos' and auth.uid()::text = (storage.foldername(name))[1]);

create policy "Users upload own photos bucket"
  on storage.objects for insert
  with check (bucket_id = 'photos' and auth.uid()::text = (storage.foldername(name))[1]);

create policy "Users delete own photos bucket"
  on storage.objects for delete
  using (bucket_id = 'photos' and auth.uid()::text = (storage.foldername(name))[1]);

-- ============================================
-- DONE.
-- ============================================
