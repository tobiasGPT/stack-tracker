-- Stack Tracker — Agent Runs (execution log)
-- Run this in the Supabase SQL Editor.
--
-- Purpose: every agent execution (peptide-blog-agent, and any future agents)
-- writes a row here. Gives you a ground-truth timeline independent of Railway
-- logs, so you can tell "when did it last run" and "why did it fail" in SQL.
--
-- This is metadata about system runs, not user data — public read is fine,
-- only service_role can write.

create table if not exists agent_runs (
  id             uuid primary key default gen_random_uuid(),
  agent          text not null,                    -- e.g. 'peptide-blog-agent'
  started_at     timestamptz not null,
  finished_at    timestamptz,
  status         text not null,                    -- 'running' | 'success' | 'error' | 'skipped_empty'
  pmids_found    int  not null default 0,
  papers_used    int  not null default 0,
  input_tokens   int,                                -- Claude API input tokens (cost tracking)
  output_tokens  int,                                -- Claude API output tokens
  post_id        uuid,                               -- FK-ish to blog_posts.id (no hard FK on purpose — keep logs even if post is deleted)
  error          text,
  created_at     timestamptz not null default now()
);

create index if not exists agent_runs_started_idx on agent_runs(agent, started_at desc);
create index if not exists agent_runs_status_idx  on agent_runs(status);

alter table agent_runs enable row level security;

-- Public read (so you can build a "last runs" widget in stack-tracker later)
drop policy if exists "Public read agent_runs" on agent_runs;
create policy "Public read agent_runs"
  on agent_runs for select
  using (true);

-- No write policies → only service_role can write (same pattern as blog_posts)
