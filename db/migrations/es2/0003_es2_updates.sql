-- Keystone — Army CPE ES2 (es2 tenant): "Updates" on My work (FIX-28, #446).
--
-- RUN THIS BY HAND IN SUPABASE (SQL editor) against the es2 project. Nothing in
-- the app runs it. Until it is run, a combine or keep-separate still works and
-- the people are still sent the channel message; the Updates block is empty
-- and the app logs a warning.
--
-- One row per person told. Survives a reload and a sign-out. "Reset Demo Data"
-- clears the table (DELETE /api/submissions). Idempotent.

create table if not exists updates (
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

create index if not exists updates_email_idx on updates (lower(email), created_at desc);

alter table public.updates enable row level security;
