# Stack Tracker — System Architecture

One diagram, one page. How the whole thing fits together.

## Overview

Stack Tracker is a personal peptide/stack logging app with an **autonomous weekly
blog agent** bolted on. The two systems share one Supabase database but are
otherwise independent — one is a frontend, the other is a cron job.

## Component diagram (mermaid)

```mermaid
flowchart LR
    User([Tobias]) --> ST[stack-tracker<br/>React + Vite PWA]
    ST -->|anon key<br/>read only| SB[(Supabase<br/>Postgres)]
    ST -->|localStorage| LS[(Cache / Read State /<br/>Bookmarks)]

    subgraph Supabase
        SB --> BP[blog_posts<br/>public]
        SB --> AR[agent_runs<br/>public]
        SB --> PN[pins / symptoms /<br/>bloodwork / etc<br/>encrypted]
        SBST[(Storage)] --> FD[feeds/peptide-blog.xml<br/>public RSS]
    end

    RW[Railway cron<br/>0 4 * * 1 UTC] --> PBA
    PBA[peptide-blog-agent<br/>python main.py] -->|service_role<br/>bypass RLS| BP
    PBA -->|service_role| AR
    PBA -->|service_role| FD
    PBA -->|efetch / esearch| PM[(PubMed<br/>E-utilities)]
    PBA -->|sonnet-4-6| CL[(Claude API)]

    Reader([RSS reader]) -.subscribes.-> FD
```

## Data-flow sequence (Monday 08:00 UAE)

```mermaid
sequenceDiagram
    participant Cron as Railway Cron
    participant Agent as peptide-blog-agent
    participant SB as Supabase
    participant PM as PubMed
    participant CL as Claude API
    participant Store as Supabase Storage

    Cron->>Agent: fire (0 4 * * 1 UTC)
    Agent->>SB: GET blog_posts.sources
    SB-->>Agent: covered PMIDs set
    loop 7 queries
        Agent->>PM: esearch (one query)
        PM-->>Agent: ranked PMIDs
    end
    Note over Agent: merge + dedupe + reciprocal-rank fusion
    Agent->>PM: efetch (full abstracts)
    PM-->>Agent: XML records
    Agent->>CL: messages.create (sonnet-4-6)
    CL-->>Agent: markdown draft
    Note over Agent: validate: ≥3 subsections, ≥2000 chars, no secrets
    Agent->>SB: POST blog_posts (upsert)
    SB-->>Agent: row id
    Agent->>SB: POST agent_runs (run record)
    Agent->>Store: PUT feeds/peptide-blog.xml (RSS regen)
    Note over Agent: container exits, Railway billed ~30-60s
```

```
┌──────────────────────────────────────────────────────────────────────────┐
│                             USER (Tobias)                               │
│                                   │                                      │
│                                   ▼                                      │
│  ┌───────────────────────────────────────────────────────────────────┐  │
│  │                      stack-tracker (React + Vite)                 │  │
│  │  ┌──────┐  ┌───────┐  ┌─────┐  ┌────────┐  ┌──────┐  ┌────────┐  │  │
│  │  │ HOME │  │ STACK │  │ LOG │  │ HEALTH │  │ BLOG │  │  CALC  │  │  │
│  │  └──────┘  └───────┘  └─────┘  └────────┘  └──┬───┘  └────────┘  │  │
│  │                                                │                  │  │
│  │                                                │ reads            │  │
│  │                                                ▼                  │  │
│  └───────────────────────────────────────────────┼──────────────────┘  │
│                                                  │                      │
│                                                  │ supabase-js          │
│                                                  │ (anon key)           │
│                                                  ▼                      │
│  ┌────────────────────────────────────────────────────────────────┐    │
│  │                          SUPABASE (Postgres)                    │    │
│  │  project: lgjtjsdelqafseakofxo                                   │    │
│  │                                                                  │    │
│  │  ┌────────────┐  ┌──────────┐  ┌───────────┐  ┌──────────────┐  │    │
│  │  │ blog_posts │  │agent_runs│  │    pins   │  │  symptoms    │  │    │
│  │  │  (public)  │  │ (public) │  │(encrypted)│  │ (encrypted)  │  │    │
│  │  └─────┬──────┘  └────┬─────┘  └───────────┘  └──────────────┘  │    │
│  │        ▲              ▲                                          │    │
│  │        │              │                  ┌────────────┐          │    │
│  │        │              │                  │ bloodwork  │          │    │
│  │        │              │                  │(encrypted) │          │    │
│  │        │              │                  └────────────┘          │    │
│  └────────┼──────────────┼──────────────────────────────────────────┘    │
│           │              │                                               │
│           │ writes       │ writes                                        │
│           │ (service     │ (service                                      │
│           │  role)       │  role)                                        │
│           │              │                                               │
│  ┌────────┴──────────────┴──────────────────────────────────────────┐    │
│  │                      RAILWAY (cron job)                          │    │
│  │  project: rare-celebration                                       │    │
│  │  service: peptide-blog-agent                                     │    │
│  │  schedule: 0 4 * * 1  (Mon 04:00 UTC = Mon 08:00 UAE)            │    │
│  │                                                                  │    │
│  │                        python main.py                            │    │
│  │                            │                                     │    │
│  │          ┌─────────────────┼─────────────────┐                   │    │
│  │          ▼                 ▼                 ▼                   │    │
│  │    ┌─────────┐       ┌──────────┐     ┌────────────┐             │    │
│  │    │ PubMed  │       │  Claude  │     │ Supabase   │             │    │
│  │    │ eutils  │       │ sonnet   │     │ blog_posts │             │    │
│  │    │ (free)  │       │   4.6    │     │ agent_runs │             │    │
│  │    └─────────┘       └──────────┘     └────────────┘             │    │
│  └──────────────────────────────────────────────────────────────────┘    │
└──────────────────────────────────────────────────────────────────────────┘
```

## Components

### stack-tracker (this repo)

- **Framework:** React 19 + Vite 8, code-split BlogView for fast initial load
- **State:** local (no Redux/Zustand), encrypted user data via `lib/vault.js`
- **Style:** inline styles with a shared "GLASS" parchment/gold design system
- **Views:**
  - `HOME` — dashboard, active protocol, today's pins, **latest blog post card**
  - `STACK` — protocol editor
  - `LOG` — injection/dose logger (encrypted → `pins` table)
  - `HEALTH` — symptom check-ins (encrypted → `symptoms` table)
  - `BLOG` — peptide science weekly roundups (public → `blog_posts` table)
  - `CALC` — dose calculator

### peptide-blog-agent (`~/peptide-blog-agent`, separate git repo)

- **Runtime:** Python 3.12 on Railway, Nixpacks-built container
- **Trigger:** Railway cron `0 4 * * 1` — one container, one-shot execution
- **Pipeline:**
  1. Query Supabase `blog_posts.sources` → set of covered PMIDs
  2. Multi-query PubMed search (7 terms), merge, dedupe, drop covered
  3. Fetch full abstracts via efetch
  4. Draft post with Claude (locked prompt structure, 3 layers of guard rails)
  5. Validate draft (min 3 `###` subsections, min 2000 chars)
  6. Upsert into `blog_posts`
  7. Log into `agent_runs` + local `run-log.jsonl`

### Supabase

One project (`lgjtjsdelqafseakofxo`) hosts everything:

| Table         | Visibility     | Writer           | Encrypted |
|---------------|----------------|------------------|-----------|
| `blog_posts`  | public read    | agent (sr)       | no        |
| `agent_runs`  | public read    | agent (sr)       | no        |
| `pins`        | owner only     | user (rls)       | **yes**   |
| `symptoms`    | owner only     | user (rls)       | **yes**   |
| `bloodwork`   | owner only     | user (rls)       | **yes**   |
| `body_metrics`| owner only     | user (rls)       | **yes**   |
| `protocols`   | owner only     | user (rls)       | **yes**   |
| `photos`      | owner only     | user (rls)       | **yes**   |

### Supabase Storage buckets

| Bucket  | Visibility | Purpose | Written by |
|---------|------------|---------|------------|
| `feeds` | public     | RSS 2.0 feed `peptide-blog.xml` | agent |

**RSS feed URL (live):**
`https://lgjtjsdelqafseakofxo.supabase.co/storage/v1/object/public/feeds/peptide-blog.xml`

Any feed reader can subscribe. Regenerated automatically on every successful
Monday publish — contains the latest 50 posts with full content embedded.

**Critical:** the service_role key lives ONLY on Railway (env var). It bypasses
RLS on every table. Never put it in frontend code, commits, or chat.

### Railway

- Project: `rare-celebration` (ID `56676271-f297-4971-b99c-cf64a7e1759f`)
- Services:
  - `MySQL` — legacy, not used by blog system
  - `vivi-agent` — the vivi&co meta agent (separate product, separate codebase)
  - `peptide-blog-agent` — this cron job

## Data flow on a Monday

```
Mon 04:00 UTC
    │
    ▼
Railway cron fires for peptide-blog-agent
    │
    ▼
Nixpacks container boots
    │
    ▼
python main.py
    │
    ├──► GET   supabase://blog_posts?select=sources
    │    (service role, bypasses RLS)
    │
    ├──► GET   eutils/esearch?term=peptide therapeutics...  [×7 queries]
    │    GET   eutils/efetch?id=...
    │
    ├──► POST  anthropic.com/v1/messages
    │    model: claude-sonnet-4-6
    │    ~15k input → ~8k output
    │
    ├──► POST  supabase://blog_posts?on_conflict=slug
    │    POST  supabase://agent_runs
    │
    ▼
Container exits, Railway bills ~30-60s of compute
    │
    ▼
(Tuesday morning, user opens stack-tracker → BLOG tab)
    │
    ▼
BlogView.jsx fetches /rest/v1/blog_posts via supabase-js (anon key)
    │
    ▼
New post appears at the top of the list
```

## Security model

- **Public blog data** (`blog_posts`, `agent_runs`): world-readable. RLS enabled
  but with a `using (true)` SELECT policy. No INSERT/UPDATE/DELETE policies →
  only service_role can write, bypassing RLS entirely.
- **Private user data** (all encrypted tables): owner-only. RLS policies gate
  every operation on `auth.uid() = user_id`. Cipher is AES-GCM, key is derived
  from the user's password via PBKDF2 + salt stored in `user_settings`.
- **Service role key**: single secret that can read/write everything. Held only
  by Railway's `peptide-blog-agent` env var and Tobias's local `.env`.

## Failure modes

| What breaks | Symptom | Fallback |
|---|---|---|
| PubMed 5xx | retry ×4 with backoff | after 4 tries, that query is skipped |
| Anthropic 5xx | retry ×4 with backoff | raises, run status='error' |
| Supabase publish fails | full markdown dumped to stdout | recoverable from Railway logs |
| Draft too thin | raises DraftTooThinError | run status='error', no DB pollution |
| No new papers (all covered) | clean exit, status='skipped_empty' | next week tries again |
| Mac asleep at cron time | **n/a** — Railway runs 24/7 | irrelevant |
| Railway down | **single point of failure** | manual `python main.py` locally |

## Manual operations

```bash
# Trigger a run manually (from laptop)
cd ~/peptide-blog-agent && .venv/bin/python main.py

# Dry-run search only (no Claude, no DB write)
cd ~/peptide-blog-agent && .venv/bin/python main.py --dry-search

# Draft mode (full pipeline except Supabase publish)
cd ~/peptide-blog-agent && .venv/bin/python main.py --draft

# See recent runs (local log)
cd ~/peptide-blog-agent && cat run-log.jsonl | tail -10

# See recent runs (Supabase, after you run agent_runs.sql)
# In Supabase SQL editor:
# select agent, started_at, status, pmids_found, papers_used, post_id
# from agent_runs
# where agent = 'peptide-blog-agent'
# order by started_at desc limit 10;

# Deploy agent changes
cd ~/peptide-blog-agent && railway up --service peptide-blog-agent --ci

# Build frontend
cd ~/stack-tracker && npm run build
```

## Files to know

- `~/peptide-blog-agent/main.py` — the whole agent pipeline
- `~/peptide-blog-agent/README.md` — agent config + deploy docs
- `~/stack-tracker/src/components/BlogView.jsx` — the BLOG tab
- `~/stack-tracker/src/components/HomeView.jsx` — latest-post card lives here
- `~/stack-tracker/supabase/schema.sql` — user (encrypted) tables
- `~/stack-tracker/supabase/blog_posts.sql` — blog table
- `~/stack-tracker/supabase/agent_runs.sql` — run-log table

## Design principles

1. **Supabase is the contract.** Agent writes → frontend reads. No shared code,
   no webhooks, no API. Schema is the only thing they both know about.
2. **Fail loud, fail isolated.** Retry transient errors, validate drafts before
   publish, dump markdown to logs on publish failure, log every run regardless.
3. **Public data public, private data encrypted.** Two worlds in one Supabase,
   separated strictly by RLS + service-role key discipline.
4. **One-shot cron, not a daemon.** Agent is a pure function: PubMed + Supabase
   state → new Supabase row. No in-memory state, no scheduler inside the
   container, no 24/7 compute cost.
