-- Stack Tracker — Blog Posts Table
-- Run this in the Supabase SQL Editor AFTER the main schema.sql
--
-- Unlike pins/symptoms/bloodwork, blog posts are PUBLIC:
--   - Anyone can read (so the frontend can display them with no auth)
--   - Only the service_role key can write (the peptide-blog-agent uses it)
--   - NOT encrypted — these are meant to be public content

create table if not exists blog_posts (
  id            uuid primary key default gen_random_uuid(),
  slug          text unique not null,
  title         text not null,
  content       text not null,                 -- full markdown body (no frontmatter)
  excerpt       text,                          -- short teaser / meta description
  tags          text[]        not null default '{}',
  sources       text[]        not null default '{}',  -- PMIDs or other source IDs
  published_at  timestamptz   not null default now(),
  created_at    timestamptz   not null default now(),
  updated_at    timestamptz   not null default now()
);

create index if not exists blog_posts_published_idx on blog_posts(published_at desc);
create index if not exists blog_posts_slug_idx      on blog_posts(slug);

alter table blog_posts enable row level security;

-- Public read (anon + authenticated)
drop policy if exists "Public read blog_posts" on blog_posts;
create policy "Public read blog_posts"
  on blog_posts for select
  using (true);

-- NO insert/update/delete policies are defined on purpose.
-- With RLS enabled and no write policies, anon/authenticated keys are blocked.
-- The service_role key bypasses RLS entirely, so only the agent can write.

-- keep updated_at fresh on edits
create or replace function blog_posts_touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

drop trigger if exists blog_posts_updated_at on blog_posts;
create trigger blog_posts_updated_at
  before update on blog_posts
  for each row execute function blog_posts_touch_updated_at();
