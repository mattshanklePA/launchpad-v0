-- Keystone: universal demo site, database set-up (one script, run by a person).
--
-- WHAT IT IS FOR
-- The demo site reuses the Commerce database. This script brings that database
-- to what the demo site's code expects. Run it BEFORE the users script
-- (db/migrations/demo/0001_demo_users_seed.sql) and BEFORE the first
-- "Reset Demo Data" on the demo site.
--
-- WHAT IT DOES AND DOES NOT DO
-- Add-only. It creates tables and columns that are missing and switches on
-- row-level security. It does not drop, rename or empty anything, and it does
-- not change or delete a single row. Safe to run more than once: a second run
-- changes nothing.
--
-- HOW TO RUN
-- Supabase, the demo site's project (today the Commerce project), SQL editor:
-- paste the whole file, press Run once. Read the two result tables at the end.

-- ---------------------------------------------------------------------------
-- Part 1. The three base tables (already there on the Commerce database; the
-- "if not exists" makes this part do nothing there. It is here so the same
-- script also works on a brand-new, empty database.)
-- ---------------------------------------------------------------------------
create table if not exists public.submissions (
  id            text        primary key,
  submitted_at  timestamptz not null default now(),
  form_data     jsonb       not null default '{}'::jsonb,
  status        text        default 'submitted',
  owner_email   text,
  business_unit text
);

create table if not exists public.users (
  id            text        primary key,
  email         text        not null unique,
  name          text        not null,
  role          text        not null default 'submitter',
  password      text        not null,
  job_role      text,
  business_unit text,
  created_at    timestamptz not null default now()
);

create table if not exists public.form_config (
  id         int         primary key default 1,
  enabled    jsonb       not null default '{}'::jsonb,
  mandatory  jsonb       not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  updated_by text,
  constraint form_config_single_row check (id = 1)
);
insert into public.form_config (id, enabled)
values (1, '{}'::jsonb)
on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- Part 2. Columns the demo site's code reads and writes. Each line does
-- nothing if the column is already there.
-- ---------------------------------------------------------------------------
alter table public.submissions add column if not exists status        text default 'submitted';
alter table public.submissions add column if not exists owner_email   text;
alter table public.submissions add column if not exists business_unit text;
alter table public.submissions add column if not exists office        text;

alter table public.users add column if not exists job_role      text;
alter table public.users add column if not exists business_unit text;
alter table public.users add column if not exists office        text;

alter table public.form_config add column if not exists mandatory jsonb not null default '{}'::jsonb;

-- ---------------------------------------------------------------------------
-- Part 3. The "Updates" table. Needed before anyone presses Combine or
-- Keep separate on the demo site. Same shape as the Army site's
-- (db/migrations/es2/0003_es2_updates.sql).
-- ---------------------------------------------------------------------------
create table if not exists public.updates (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  kind text not null,
  title text not null,
  body text not null,
  why text not null default '',
  link text not null default '',
  link_label text not null default '',
  submission_id text,
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index if not exists updates_email_idx on public.updates (lower(email), created_at desc);

-- ---------------------------------------------------------------------------
-- Part 4. Four small helper tables. The app works without them; with them a
-- reset reaches every open browser, a record opens with its saved read, and
-- AI calls and AI failures are counted. Same shapes as scripts 0006 to 0009.
-- ---------------------------------------------------------------------------
create table if not exists public.demo_state (
  id             int primary key default 1,
  last_reset_at  timestamptz,
  constraint demo_state_single_row check (id = 1)
);
insert into public.demo_state (id) values (1) on conflict (id) do nothing;

create table if not exists public.plumb_reads (
  submission_id text primary key,
  read          jsonb not null,
  fingerprint   text not null,
  saved_at      timestamptz not null default now()
);

create table if not exists public.ai_usage (
  id            bigint generated always as identity primary key,
  created_at    timestamptz not null default now(),
  tenant        text not null,
  action        text not null,
  submission_id text,
  tokens_in     int  not null default 0,
  tokens_out    int  not null default 0,
  duration_ms   int  not null default 0,
  success       boolean not null
);
create index if not exists ai_usage_created_at_idx on public.ai_usage (created_at desc);
create index if not exists ai_usage_action_idx on public.ai_usage (action);

create table if not exists public.ai_failures (
  id            bigint generated always as identity primary key,
  created_at    timestamptz not null default now(),
  tenant        text not null,
  label         text not null,
  outcome       text not null check (outcome in ('repaired', 'retried', 'failed')),
  attempt       int  not null,
  model_id      text,
  error_name    text,
  error_message text,
  raw_text      text
);
create index if not exists ai_failures_created_at_idx on public.ai_failures (created_at desc);

-- ---------------------------------------------------------------------------
-- Part 5. Lock every table to the server. The app reads and writes only
-- through its server key, which is not affected by this. With row-level
-- security on and no rule written, the key that ships to browsers can read
-- and write nothing. Each line does nothing if it is already on.
-- ---------------------------------------------------------------------------
alter table public.submissions enable row level security;
alter table public.users       enable row level security;
alter table public.form_config enable row level security;
alter table public.updates     enable row level security;
alter table public.demo_state  enable row level security;
alter table public.plumb_reads enable row level security;
alter table public.ai_usage    enable row level security;
alter table public.ai_failures enable row level security;

-- ---------------------------------------------------------------------------
-- Part 6. Two result tables to read. Nothing below changes anything.
-- ---------------------------------------------------------------------------
-- Result 1: expect 8 rows, and "locked" true on every one.
select c.relname as table_name, c.relrowsecurity as locked
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind = 'r'
  and c.relname in ('submissions','users','form_config','updates','demo_state','plumb_reads','ai_usage','ai_failures')
order by c.relname;

-- Result 2: what is in the database now (for the record, before the first reset).
select
  (select count(*) from public.submissions) as ideas_now,
  (select count(*) from public.users)       as users_now,
  (select count(*) from public.users where office is not null) as users_with_an_office,
  (select enabled   <> '{}'::jsonb from public.form_config where id = 1) as form_fields_switched,
  (select mandatory <> '{}'::jsonb from public.form_config where id = 1) as form_fields_made_mandatory;
