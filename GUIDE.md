# Tobias' Quickstart — Peptide Blog System

One page. For when you're tired and need muscle memory.

## Read the blog

1. Open stack-tracker (local: `cd ~/stack-tracker && npm run dev` → http://localhost:5174/)
2. Click **BLOG** tab in the nav
3. Keyboard shortcuts:
   - `/` — focus search
   - `j`/`k` — move through the list
   - `Enter` — open highlighted post
   - `Esc` — back to list
   - `f` — focus mode (reading distraction-free)
   - `Cmd+K` — command palette (fuzzy jump to any post)
   - `★` icon — bookmark a post
   - `⚃` icon — random post

## Manual agent run (no cron wait)

```bash
cd ~/peptide-blog-agent
.venv/bin/python main.py
```

Or from the Railway dashboard:
https://railway.com/project/56676271-f297-4971-b99c-cf64a7e1759f
→ `peptide-blog-agent` service → Deployments → Redeploy

## Safe prompt iteration (no DB write, no cost unless you tell it)

```bash
cd ~/peptide-blog-agent
.venv/bin/python main.py --draft         # generates + saves locally, skips Supabase
.venv/bin/python main.py --dry-search    # PubMed search only, no Claude call ($0)
```

## Subscribe to the RSS feed

```
https://lgjtjsdelqafseakofxo.supabase.co/storage/v1/object/public/feeds/peptide-blog.xml
```

Paste that into Feedly, Inoreader, NetNewsWire, Reeder, or any feed reader.

Also available as a **copy button** in the stack-tracker BLOG tab stats footer.

## Debug a failed Monday

In order of what to check:

```bash
# 1. Did the agent run? (Railway log)
cd ~/peptide-blog-agent
railway logs --service peptide-blog-agent | tail -40

# 2. Local run log (last 30 runs, offline-accessible)
cat ~/peptide-blog-agent/run-log.jsonl | tail -5 | python3 -m json.tool

# 3. Supabase agent_runs table (only after you run agent_runs.sql)
# In Supabase SQL editor:
#   select started_at, status, pmids_found, papers_used, error
#   from agent_runs where agent = 'peptide-blog-agent'
#   order by started_at desc limit 10;

# 4. Check what's currently in the blog
curl -s "https://lgjtjsdelqafseakofxo.supabase.co/rest/v1/blog_posts?select=id,title,published_at&order=published_at.desc" \
  -H "apikey: $SUPABASE_ANON_KEY" | python3 -m json.tool
```

## Tweak the prompt

All prompt content lives in `~/peptide-blog-agent/main.py` → `write_post()`.

Workflow:
1. Edit the prompt
2. `python main.py --draft` to test without publishing
3. Read `posts/YYYY-MM-DD-peptide-roundup.md`
4. Iterate until it's what you want
5. `git commit` + `railway up --service peptide-blog-agent --ci`

## Change the schedule

Edit `~/peptide-blog-agent/railway.json` → `deploy.cronSchedule`. Cron expressions are **UTC**.

- Current: `0 4 * * 1` (Monday 04:00 UTC = Monday 08:00 UAE)
- Daily 8am UTC: `0 8 * * *`
- Twice weekly Mon+Thu 8am UTC: `0 8 * * 1,4`

Then: `git commit` + `railway up --service peptide-blog-agent --ci`

## Change the topics / search queries

Set `PUBMED_QUERIES` env var in Railway (comma-separated) — no code change needed.

Defaults:
```
peptide therapeutics, therapeutic peptide, cell-penetrating peptide,
peptide vaccine, peptide drug delivery, GLP-1 peptide, peptide biologics
```

## Install stack-tracker as an app on your phone

Stack-tracker is a PWA. Once you host it:
- **iPhone:** Open in Safari → Share → Add to Home Screen
- **Android:** Open in Chrome → ⋮ menu → Install app

The blog posts are cached for 30 days, so it reads offline after the first visit.

## Run tests

```bash
cd ~/peptide-blog-agent
.venv/bin/python -m pytest tests/ -q
# Should print: 47 passed in 0.3s
```

Tests also run automatically on every `git push` via GitHub Actions.

## Important URLs

| What | URL |
|---|---|
| peptide-blog-agent repo | https://github.com/tobiasGPT/peptide-blog-agent |
| stack-tracker repo | https://github.com/tobiasGPT/stack-tracker |
| Railway project | https://railway.com/project/56676271-f297-4971-b99c-cf64a7e1759f |
| Supabase project | https://supabase.com/dashboard/project/lgjtjsdelqafseakofxo |
| RSS feed | https://lgjtjsdelqafseakofxo.supabase.co/storage/v1/object/public/feeds/peptide-blog.xml |

## Important files

| File | Purpose |
|---|---|
| `~/peptide-blog-agent/main.py` | Whole agent pipeline |
| `~/peptide-blog-agent/README.md` | Agent-specific docs |
| `~/peptide-blog-agent/tests/test_main.py` | Unit tests |
| `~/stack-tracker/src/components/BlogView.jsx` | BLOG tab UI |
| `~/stack-tracker/SYSTEM_ARCHITECTURE.md` | Full system diagram |
| `~/stack-tracker/supabase/agent_runs.sql` | **Still needs to be run in Supabase SQL editor** |
| `~/SESSION_2026-04-11_CHANGELOG.md` | Everything built in the 2026-04-11 session |
