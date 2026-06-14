import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "../lib/supabase";

// Code-split: react-markdown is ~115kb gzipped. Only load it when a user opens
// a post (PostDetail renders), keeping the initial bundle fast.
const ReactMarkdown = lazy(() => import("react-markdown"));

// ---- Design tokens (match App.jsx GLASS aesthetic) ----
const MONO      = "'DM Mono', 'Courier New', monospace";
const GOLD      = "#C8A876";
const GOLD_DIM  = "#B0A896";
const GOLD_SOFT = "rgba(200, 168, 118, 0.28)";
const TEXT      = "#E8E0D0";
const TEXT_SOFT = "#C8C0B0";
const TEXT_MUTE = "#9A9488";

const PANEL = {
  background: "rgba(30, 30, 36, 0.82)",
  backdropFilter: "blur(24px) saturate(180%)",
  WebkitBackdropFilter: "blur(24px) saturate(180%)",
  border: "0.5px solid rgba(200, 168, 118, 0.28)",
  borderRadius: 8,
  boxShadow: "0 4px 14px rgba(0,0,0,0.5), inset 0 0.5px 0 rgba(255,255,255,0.08)",
};

const INPUT_STYLE = {
  background: "rgba(255,255,255,0.04)",
  backdropFilter: "blur(24px) saturate(180%)",
  WebkitBackdropFilter: "blur(24px) saturate(180%)",
  border: "0.5px solid rgba(200,168,118,0.18)",
  borderRadius: 6,
  padding: "11px 14px",
  color: TEXT,
  fontSize: 13,
  fontFamily: MONO,
  outline: "none",
  width: "100%",
  boxSizing: "border-box",
};

// ---- localStorage cache ----
const CACHE_KEY = "stack_tracker_blog_posts_cache_v1";
const CACHE_TTL_MS = 1000 * 60 * 60 * 24 * 30; // keep 30 days

// ---- Bookmarks + read state (per-user, local only) ----
const READ_KEY      = "stack_tracker_blog_read_v1";
const BOOKMARK_KEY  = "stack_tracker_blog_bookmarks_v1";
const LAST_SEEN_KEY = "stack_tracker_blog_last_seen_v1";

function loadIdSet(key) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return new Set();
    const arr = JSON.parse(raw);
    return new Set(Array.isArray(arr) ? arr : []);
  } catch {
    return new Set();
  }
}

function saveIdSet(key, set) {
  try {
    localStorage.setItem(key, JSON.stringify([...set]));
  } catch { /* quota */ }
}

function loadCache() {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.posts)) return null;
    if (Date.now() - (parsed.at || 0) > CACHE_TTL_MS) return null;
    return parsed;
  } catch {
    return null;
  }
}

function saveCache(posts) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify({ at: Date.now(), posts }));
  } catch {
    // quota / disabled storage — not worth surfacing
  }
}

// ---- Helpers ----
const fmtDate = (iso, long = false) =>
  new Date(iso)
    .toLocaleDateString("en-GB", {
      day: "numeric",
      month: long ? "long" : "short",
      year: "numeric",
    })
    .toUpperCase();

// ~200 wpm is the conventional reading speed for English prose
const readingMinutes = (content) => {
  if (!content) return 1;
  const words = content.trim().split(/\s+/).length;
  return Math.max(1, Math.round(words / 200));
};

const stripMarkdown = (s) =>
  (s || "")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\*([^*]+)\*/g, "$1")
    .replace(/`([^`]+)`/g, "$1");

// Slugify a heading so TOC links and rendered h2 ids match exactly
const headingSlug = (text) =>
  (text || "")
    .toLowerCase()
    .replace(/[^\w\s-]/g, "")
    .replace(/[\s_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);

// Highlight query matches inside a plain string. Returns a fragment of
// alternating text + <mark> spans. Case-insensitive, literal match.
function highlightMatches(text, query) {
  if (!text) return text;
  const q = (query || "").trim();
  if (!q) return text;
  const lower = text.toLowerCase();
  const qLower = q.toLowerCase();
  const parts = [];
  let i = 0;
  let key = 0;
  while (i < text.length) {
    const idx = lower.indexOf(qLower, i);
    if (idx === -1) {
      parts.push(text.slice(i));
      break;
    }
    if (idx > i) parts.push(text.slice(i, idx));
    parts.push(
      <mark key={key++} style={{
        background: "rgba(200, 168, 118, 0.22)",
        color: "#F5E6C8",
        borderRadius: 2,
        padding: "0 2px",
      }}>
        {text.slice(idx, idx + q.length)}
      </mark>
    );
    i = idx + q.length;
  }
  return <>{parts}</>;
}

// Recursively flatten react children into plain text (needed for h2 slug)
const childrenToText = (children) => {
  if (children == null) return "";
  if (typeof children === "string" || typeof children === "number") return String(children);
  if (Array.isArray(children)) return children.map(childrenToText).join("");
  if (typeof children === "object" && "props" in children) return childrenToText(children.props.children);
  return "";
};

// Simple toast hook (Task 72). Returns [toasts, push] — stacks up to 3.
function useToasts() {
  const [toasts, setToasts] = useState([]);
  const push = (message) => {
    const id = Math.random().toString(36).slice(2);
    setToasts((t) => [...t.slice(-2), { id, message }]);
    setTimeout(() => {
      setToasts((t) => t.filter((x) => x.id !== id));
    }, 2400);
  };
  return [toasts, push];
}

function ToastStack({ toasts }) {
  if (toasts.length === 0) return null;
  return (
    <div style={{
      position: "fixed",
      bottom: 80,
      right: 24,
      display: "flex",
      flexDirection: "column-reverse",
      gap: 8,
      zIndex: 150,
      pointerEvents: "none",
    }}>
      {toasts.map((t) => (
        <div
          key={t.id}
          style={{
            background: "rgba(30,30,36,0.92)",
            backdropFilter: "blur(20px) saturate(180%)",
            WebkitBackdropFilter: "blur(20px) saturate(180%)",
            border: "0.5px solid rgba(200, 168, 118, 0.4)",
            borderRadius: 4,
            padding: "10px 14px",
            fontSize: 10,
            letterSpacing: 1.5,
            fontFamily: "'DM Mono', 'Courier New', monospace",
            color: "#C8A876",
            textTransform: "uppercase",
            boxShadow: "0 6px 18px rgba(0,0,0,0.5)",
            animation: "toastSlide 0.3s ease-out",
          }}
        >
          {t.message}
        </div>
      ))}
    </div>
  );
}

// Narrow-viewport hook (Task 54). Returns true when viewport < 500px.
function useIsNarrow() {
  const [narrow, setNarrow] = useState(
    typeof window === "undefined" ? false : window.innerWidth < 500
  );
  useEffect(() => {
    const onResize = () => setNarrow(window.innerWidth < 500);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);
  return narrow;
}

const relativeTime = (iso) => {
  if (!iso) return "never";
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.round(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.round(hrs / 24);
  if (days < 30) return `${days}d ago`;
  const months = Math.round(days / 30);
  return `${months}mo ago`;
};

const STATUS_COLORS = {
  success:       { bg: "rgba(126, 184, 164, 0.1)",  border: "rgba(126, 184, 164, 0.4)", text: "#7EB8A4" },
  error:         { bg: "rgba(200, 126, 126, 0.1)",  border: "rgba(200, 126, 126, 0.4)", text: "#C87E7E" },
  running:       { bg: "rgba(200, 168, 118, 0.1)",  border: "rgba(200, 168, 118, 0.4)", text: GOLD },
  skipped_empty: { bg: "rgba(154, 148, 136, 0.08)", border: "rgba(154, 148, 136, 0.3)", text: TEXT_MUTE },
  unknown:       { bg: "rgba(154, 148, 136, 0.08)", border: "rgba(154, 148, 136, 0.3)", text: TEXT_MUTE },
};

// ============================================================
// Root component
// ============================================================
// ---- Ask box: RAG Q&A over the published research (calls the `ask` edge fn) ----
// Compact markdown renderer for the grounded answer (answers are short prose
// with inline [1][2] citations — render those as plain text).
const ASK_MD_COMPONENTS = {
  h1: ({ children }) => <strong style={{ color: TEXT }}>{children}</strong>,
  h2: ({ children }) => <strong style={{ color: TEXT }}>{children}</strong>,
  h3: ({ children }) => <strong style={{ color: TEXT }}>{children}</strong>,
  p: ({ children }) => (
    <p style={{ margin: "0 0 12px", color: TEXT_SOFT, lineHeight: 1.7 }}>{children}</p>
  ),
  a: ({ children, href }) => (
    <a href={href} target="_blank" rel="noreferrer" style={{
      color: GOLD, textDecoration: "underline",
      textDecorationColor: "rgba(200,168,118,0.45)", textUnderlineOffset: 2,
    }}>{children}</a>
  ),
  strong: ({ children }) => <strong style={{ color: TEXT, fontWeight: 700 }}>{children}</strong>,
  em: ({ children }) => <em style={{ color: GOLD, fontStyle: "italic" }}>{children}</em>,
  ol: ({ children }) => <ol style={{ paddingLeft: 20, color: TEXT_SOFT, margin: "0 0 12px" }}>{children}</ol>,
  ul: ({ children }) => <ul style={{ paddingLeft: 20, color: TEXT_SOFT, margin: "0 0 12px" }}>{children}</ul>,
  li: ({ children }) => <li style={{ marginBottom: 6 }}>{children}</li>,
  code: ({ children }) => (
    <code style={{
      background: "rgba(200,168,118,0.08)", border: "0.5px solid rgba(200,168,118,0.15)",
      borderRadius: 3, padding: "1px 5px", fontSize: 12, color: GOLD,
    }}>{children}</code>
  ),
};

// The canned reply from the edge fn when nothing in the corpus matches.
const ASK_EMPTY = "I don't have any published research covering that yet.";

function AskBox({ onOpenSlug }) {
  const narrow = useIsNarrow();
  const [question, setQuestion] = useState("");
  const [asking, setAsking]     = useState(false);
  const [result, setResult]     = useState(null);  // { answer, sources }
  const [askError, setAskError] = useState(null);

  const canAsk = question.trim().length >= 3 && question.trim().length <= 1000 && !asking;

  const submit = async () => {
    if (!canAsk) return;
    const q = question.trim();
    setAsking(true);
    setAskError(null);
    setResult(null);
    try {
      const { data, error } = await supabase.functions.invoke("ask", {
        body: { question: q },
      });
      if (error) {
        // supabase-js wraps non-2xx as FunctionsHttpError; pull the server's
        // JSON {error} body and surface a friendly message for throttling.
        let msg = error.message || "Something went wrong. Try again.";
        const status = error.context?.status;
        try {
          const body = await error.context?.json?.();
          if (body?.error) msg = body.error;
        } catch { /* non-JSON body */ }
        if (status === 429) {
          msg = "That's a lot of questions fast — give it a few seconds and try again.";
        } else if (status === undefined) {
          // No HTTP status => network/relay failure (error.context isn't a Response).
          msg = navigator.onLine
            ? "Couldn't reach the research service — try again in a moment."
            : "You appear to be offline — reconnect and try again.";
        }
        throw new Error(msg);
      }
      setResult(data);
    } catch (e) {
      setAskError(e?.message || String(e));
    } finally {
      setAsking(false);
    }
  };

  const onKeyDown = (e) => {
    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      submit();
    }
  };

  const answerText = (result?.answer || "").trim();
  const hasSources = (result?.sources?.length ?? 0) > 0;
  const noMatch = (answerText === "" || answerText === ASK_EMPTY) && !hasSources;
  // Empty answer but real sources => don't collapse into the canned "no research" line.
  const bodyText = answerText
    || (hasSources ? "I found related research but couldn't summarize it — see the sources below." : ASK_EMPTY);

  return (
    <div style={{
      marginBottom: 18,
      padding: narrow ? 14 : 16,
      borderRadius: 8,
      border: `0.5px solid ${GOLD_SOFT}`,
      background: "linear-gradient(180deg, rgba(200,168,118,0.06), rgba(255,255,255,0.02))",
      backdropFilter: "blur(24px) saturate(180%)",
      WebkitBackdropFilter: "blur(24px) saturate(180%)",
      boxShadow: "0 0 24px rgba(200,168,118,0.08)",
    }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10, flexWrap: "wrap" }}>
        <span style={{
          fontFamily: MONO, fontSize: 9, letterSpacing: 2.5, color: GOLD,
          textTransform: "uppercase", fontWeight: 700,
        }}>✦ Ask the research</span>
        <span style={{
          fontFamily: MONO, fontSize: 8, letterSpacing: 1.5, color: GOLD_DIM,
          textTransform: "uppercase",
        }}>grounded · cited</span>
      </div>

      <div style={{
        display: "flex", gap: 8, alignItems: "stretch",
        flexDirection: narrow ? "column" : "row",
      }}>
        <textarea
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          onKeyDown={onKeyDown}
          placeholder="e.g. What does the research say about BPC-157 and tendon healing?"
          rows={2}
          maxLength={1000}
          style={{ ...INPUT_STYLE, resize: "vertical", minHeight: 46, lineHeight: 1.5 }}
        />
        <button
          onClick={submit}
          disabled={!canAsk}
          style={{
            ...INPUT_STYLE,
            width: narrow ? "100%" : 100,
            cursor: canAsk ? "pointer" : "default",
            color: canAsk ? GOLD : GOLD_DIM,
            borderColor: GOLD_SOFT,
            background: "rgba(200,168,118,0.10)",
            fontWeight: 700,
            letterSpacing: 2,
            textTransform: "uppercase",
            fontSize: 11,
            opacity: canAsk ? 1 : 0.6,
            whiteSpace: "nowrap",
          }}
        >
          {asking ? "…" : "Ask"}
        </button>
      </div>

      <div style={{
        fontFamily: MONO, fontSize: 8, letterSpacing: 1, color: GOLD_DIM,
        marginTop: 6, opacity: 0.85,
      }}>
        ⌘/Ctrl + Enter · answers only from published posts · research summary, not medical advice
      </div>

      {asking && (
        <div style={{
          marginTop: 14, fontFamily: MONO, fontSize: 10, letterSpacing: 2,
          color: GOLD_DIM, textTransform: "uppercase",
        }}>
          Searching the research…
        </div>
      )}

      {askError && !asking && (
        <div style={{
          marginTop: 14, padding: "10px 12px", borderRadius: 6,
          border: "0.5px solid rgba(200,120,90,0.4)",
          background: "rgba(200,120,90,0.08)",
          fontFamily: MONO, fontSize: 11, color: "#D69A82", lineHeight: 1.5,
        }}>
          {askError}
        </div>
      )}

      {result && !asking && (
        <div style={{ marginTop: 16 }}>
          <div style={{
            fontFamily: MONO, fontSize: 8, letterSpacing: 2, color: GOLD_DIM,
            textTransform: "uppercase", marginBottom: 8,
          }}>
            {noMatch ? "No match" : "Answer"}
          </div>
          <div style={{ fontSize: narrow ? 12 : 13, color: TEXT_SOFT }}>
            <Suspense fallback={
              <div style={{ color: GOLD_DIM, fontFamily: MONO, fontSize: 10 }}>…</div>
            }>
              <ReactMarkdown components={ASK_MD_COMPONENTS}>
                {bodyText}
              </ReactMarkdown>
            </Suspense>
          </div>

          {result.sources?.length > 0 && (
            <div style={{ marginTop: 14 }}>
              <div style={{
                fontFamily: MONO, fontSize: 8, letterSpacing: 2, color: GOLD_DIM,
                textTransform: "uppercase", marginBottom: 8,
              }}>
                Sources
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                {result.sources.map((s) => (
                  <button
                    key={s.slug}
                    onClick={() => onOpenSlug?.(s.slug)}
                    title="Open this post"
                    style={{
                      textAlign: "left",
                      display: "flex", alignItems: "center", gap: 10,
                      padding: "8px 10px", borderRadius: 6,
                      border: "0.5px solid rgba(200,168,118,0.18)",
                      background: "rgba(255,255,255,0.03)",
                      cursor: "pointer", color: TEXT,
                      fontFamily: MONO, fontSize: 11,
                    }}
                  >
                    <span style={{ color: GOLD }}>→</span>
                    <span style={{ flex: 1, minWidth: 0 }}>{s.title}</span>
                    <span style={{ color: GOLD_DIM, fontSize: 9, letterSpacing: 1 }}>
                      {Math.round((s.similarity ?? 0) * 100)}%
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default function BlogView() {
  const cached = loadCache();

  const [posts, setPosts]           = useState(cached?.posts || []);
  const [loading, setLoading]       = useState(!cached);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError]           = useState(null);
  const [selected, setSelected]     = useState(null);
  const [query, setQuery]           = useState("");
  const [activeTags, setActiveTags] = useState(new Set());
  const [lastRun, setLastRun]       = useState(null);
  const [listIndex, setListIndex]   = useState(0);  // keyboard-nav cursor
  const [online, setOnline]         = useState(
    typeof navigator === "undefined" ? true : navigator.onLine
  );
  const [readIds, setReadIds]           = useState(() => loadIdSet(READ_KEY));
  const [bookmarkIds, setBookmarkIds]   = useState(() => loadIdSet(BOOKMARK_KEY));
  const [showBookmarked, setShowBookmarked] = useState(false);
  const [paletteOpen, setPaletteOpen]   = useState(false);
  const [toasts, pushToast] = useToasts();
  const [lastSeenAt, setLastSeenAt] = useState(() => {
    try {
      const v = localStorage.getItem(LAST_SEEN_KEY);
      return v ? parseInt(v, 10) : 0;
    } catch {
      return 0;
    }
  });
  const searchRef = useRef(null);
  const savedScrollY = useRef(0);

  // Count posts newer than the last recorded visit
  const newSinceLastVisit = useMemo(() => {
    if (!lastSeenAt) return 0;
    return posts.filter((p) => new Date(p.published_at).getTime() > lastSeenAt).length;
  }, [posts, lastSeenAt]);

  // Mark all current as "seen" — called on demand
  const markAllSeen = () => {
    const now = Date.now();
    try { localStorage.setItem(LAST_SEEN_KEY, String(now)); } catch { /* empty */ }
    setLastSeenAt(now);
    pushToast("marked all as seen");
  };

  // Open a post by slug (used by the Ask box "Sources" links). `ask` cites from
  // the full corpus, which can exceed the loaded list (or precede a cache
  // refresh), so on a local miss fetch the single post by slug on demand.
  const openSlug = async (slug) => {
    const found = posts.find((p) => p.slug === slug);
    if (found) { setSelected(found); return; }
    const { data, error } = await supabase
      .from("blog_posts")
      .select("id,slug,title,excerpt,tags,sources,content,published_at")
      .eq("slug", slug)
      .maybeSingle();
    if (!error && data) setSelected(data);
    else pushToast("couldn't open that post");
  };

  // Mark post as read when opened
  useEffect(() => {
    if (!selected) return;
    setReadIds((prev) => {
      if (prev.has(selected.id)) return prev;
      const next = new Set(prev);
      next.add(selected.id);
      saveIdSet(READ_KEY, next);
      return next;
    });
  }, [selected]);

  // Scroll restoration: save Y when opening a post, restore when closing
  useEffect(() => {
    if (selected) {
      savedScrollY.current = window.scrollY;
      return;
    }
    // Just returned to list — restore the saved scroll position
    if (savedScrollY.current > 0) {
      requestAnimationFrame(() => {
        window.scrollTo({ top: savedScrollY.current, behavior: "auto" });
      });
    }
  }, [selected]);

  const toggleBookmark = (id) => {
    setBookmarkIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
        pushToast("bookmark removed");
      } else {
        next.add(id);
        pushToast("bookmarked ★");
      }
      saveIdSet(BOOKMARK_KEY, next);
      return next;
    });
  };

  // Online/offline listener (Task 31)
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
  }, []);

  // Cmd+K / Ctrl+K opens the command palette globally (Task 68)
  useEffect(() => {
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && (e.key === "k" || e.key === "K")) {
        e.preventDefault();
        setPaletteOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (cached) setRefreshing(true);
      try {
        const { data, error } = await supabase
          .from("blog_posts")
          .select("id,slug,title,excerpt,tags,sources,content,published_at")
          .order("published_at", { ascending: false })
          .limit(100);
        if (error) throw error;
        if (cancelled) return;
        const fresh = data || [];
        setPosts(fresh);
        saveCache(fresh);
      } catch (e) {
        if (!cancelled) setError(e.message || String(e));
      } finally {
        if (!cancelled) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Hash-based deep linking: #blog/<slug> auto-selects matching post.
  // Also listens to hashchange so browser back/forward work.
  useEffect(() => {
    const applyHash = () => {
      const h = (window.location.hash || "").replace(/^#\/?/, "");
      const m = h.match(/^blog\/(.+)$/);
      if (m) {
        const slug = decodeURIComponent(m[1]);
        const found = posts.find((p) => p.slug === slug);
        if (found) setSelected(found);
      } else {
        // If the hash is cleared, close detail
        setSelected((cur) => (cur ? null : cur));
      }
    };
    applyHash();
    window.addEventListener("hashchange", applyHash);
    return () => window.removeEventListener("hashchange", applyHash);
  }, [posts]);

  // When a post is selected/deselected, sync to the URL hash
  useEffect(() => {
    if (selected) {
      const want = `#blog/${encodeURIComponent(selected.slug)}`;
      if (window.location.hash !== want) {
        // Use pushState so back button closes the post
        window.history.pushState(null, "", want);
      }
    } else {
      const h = window.location.hash || "";
      if (h.startsWith("#blog/")) {
        window.history.pushState(null, "", window.location.pathname + window.location.search);
      }
    }
  }, [selected]);

  // Fetch latest agent run (runs in parallel, non-blocking)
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { data, error } = await supabase
          .from("agent_runs")
          .select("status,started_at,finished_at,pmids_found,papers_used,error")
          .eq("agent", "peptide-blog-agent")
          .order("started_at", { ascending: false })
          .limit(1);
        if (error) throw error;
        if (!cancelled && data && data.length > 0) setLastRun(data[0]);
      } catch {
        // agent_runs table may not exist yet — silently skip
      }
    })();
    return () => { cancelled = true; };
  }, []);

  // Compute unique tags across all posts
  const allTags = useMemo(() => {
    const counts = new Map();
    for (const p of posts) {
      for (const t of p.tags || []) {
        counts.set(t, (counts.get(t) || 0) + 1);
      }
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([t]) => t);
  }, [posts]);

  // Filter for list view (query AND tags AND bookmarks)
  const filtered = useMemo(() => {
    let out = posts;
    if (showBookmarked) {
      out = out.filter((p) => bookmarkIds.has(p.id));
    }
    if (activeTags.size > 0) {
      out = out.filter((p) => (p.tags || []).some((t) => activeTags.has(t)));
    }
    if (query.trim()) {
      const q = query.trim().toLowerCase();
      out = out.filter((p) => {
        const haystack = [
          p.title,
          p.excerpt,
          (p.tags || []).join(" "),
          (p.sources || []).join(" "),
          p.content,  // full-text search (Task 77)
        ].filter(Boolean).join(" ").toLowerCase();
        return haystack.includes(q);
      });
    }
    return out;
  }, [posts, query, activeTags, showBookmarked, bookmarkIds]);

  const unreadCount = useMemo(
    () => posts.filter((p) => !readIds.has(p.id)).length,
    [posts, readIds]
  );

  const openRandomPost = () => {
    if (filtered.length === 0) return;
    const p = filtered[Math.floor(Math.random() * filtered.length)];
    setSelected(p);
  };

  const exportAllPosts = () => {
    if (posts.length === 0) return;
    const blob = new Blob([JSON.stringify(posts, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `peptide-blog-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 500);
    pushToast(`exported ${posts.length} posts`);
  };

  // Reset list cursor when filter changes
  useEffect(() => { setListIndex(0); }, [query, activeTags]);

  // Keyboard shortcuts (list view only)
  useEffect(() => {
    if (selected) return;
    const onKey = (e) => {
      // Don't hijack while typing in the search field
      const target = e.target;
      const isTyping = target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA");

      if (e.key === "/" && !isTyping) {
        e.preventDefault();
        searchRef.current?.focus();
        return;
      }
      if (isTyping) return;

      if (e.key === "j" || e.key === "ArrowDown") {
        e.preventDefault();
        setListIndex((i) => Math.min(filtered.length - 1, i + 1));
      } else if (e.key === "k" || e.key === "ArrowUp") {
        e.preventDefault();
        setListIndex((i) => Math.max(0, i - 1));
      } else if (e.key === "Enter") {
        if (filtered[listIndex]) {
          e.preventDefault();
          setSelected(filtered[listIndex]);
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [filtered, listIndex, selected]);

  // Escape to close detail view
  useEffect(() => {
    if (!selected) return;
    const onKey = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setSelected(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selected]);

  const toggleTag = (tag) => {
    setActiveTags((prev) => {
      const next = new Set(prev);
      if (next.has(tag)) next.delete(tag);
      else next.add(tag);
      return next;
    });
  };

  // Prev/next relative to `selected` in the full posts list (not filtered)
  const postNeighbors = useMemo(() => {
    if (!selected) return { prev: null, next: null };
    const idx = posts.findIndex((p) => p.id === selected.id);
    return {
      prev: idx > 0 ? posts[idx - 1] : null,
      next: idx >= 0 && idx < posts.length - 1 ? posts[idx + 1] : null,
    };
  }, [posts, selected]);

  if (loading) {
    return (
      <div style={{
        color: GOLD_DIM, fontSize: 10, letterSpacing: 3,
        fontFamily: MONO, padding: 40, textAlign: "center",
      }}>LOADING POSTS…</div>
    );
  }

  if (error && posts.length === 0) {
    return (
      <div style={{
        color: "#C87E7E", fontSize: 12, fontFamily: MONO,
        padding: 20, ...PANEL,
      }}>
        <div style={{ fontSize: 10, letterSpacing: 2, marginBottom: 8, color: GOLD_DIM }}>ERROR</div>
        {error}
      </div>
    );
  }

  const palette = paletteOpen && (
    <CommandPalette
      posts={posts}
      onSelect={(p) => { setSelected(p); setPaletteOpen(false); }}
      onClose={() => setPaletteOpen(false)}
    />
  );

  if (selected) {
    return (
      <>
        <PostDetail
          post={selected}
          prev={postNeighbors.prev}
          next={postNeighbors.next}
          onBack={() => setSelected(null)}
          onSelect={(p) => setSelected(p)}
        />
        {palette}
        <ToastStack toasts={toasts} />
      </>
    );
  }

  return (
    <div>
      <div style={{
        display: "flex", alignItems: "center", justifyContent: "space-between",
        marginBottom: 14, gap: 12, flexWrap: "wrap",
      }}>
        <div style={{
          fontSize: 10, color: GOLD_DIM, letterSpacing: 3, textTransform: "uppercase",
        }}>
          Peptide Science · Weekly Roundups
        </div>
        {refreshing && (
          <div style={{ fontSize: 8, color: TEXT_MUTE, letterSpacing: 1.5, fontFamily: MONO }}>
            REFRESHING…
          </div>
        )}
      </div>

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        {lastRun && <AgentRunPill run={lastRun} />}
        {!online && <OfflinePill />}
        {newSinceLastVisit > 0 && (
          <button
            onClick={markAllSeen}
            title="Click to mark all as seen"
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              padding: "8px 12px",
              marginBottom: 14,
              background: "rgba(200, 168, 118, 0.12)",
              border: "0.5px solid rgba(200, 168, 118, 0.5)",
              borderRadius: 4,
              fontFamily: MONO,
              fontSize: 9,
              letterSpacing: 1.5,
              color: GOLD,
              textTransform: "uppercase",
              cursor: "pointer",
              boxShadow: "0 0 12px rgba(200, 168, 118, 0.2)",
            }}
          >
            <span style={{
              display: "inline-block",
              width: 6, height: 6, borderRadius: "50%",
              background: GOLD,
              boxShadow: `0 0 8px ${GOLD}`,
            }} />
            {newSinceLastVisit} NEW SINCE LAST VISIT
          </button>
        )}
      </div>

      <AskBox onOpenSlug={openSlug} />

      <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
        <input
          ref={searchRef}
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search posts by title, tag, or PMID…  (press /)"
          style={INPUT_STYLE}
        />
        <button
          onClick={openRandomPost}
          title="Open a random post"
          style={{
            ...INPUT_STYLE,
            width: 48,
            padding: 0,
            cursor: "pointer",
            color: GOLD,
            fontSize: 16,
          }}
        >
          ⚃
        </button>
        <button
          onClick={() => setShowBookmarked((s) => !s)}
          title={showBookmarked ? "Show all posts" : "Show only bookmarks"}
          style={{
            ...INPUT_STYLE,
            width: 48,
            padding: 0,
            cursor: "pointer",
            color: showBookmarked ? GOLD : GOLD_DIM,
            borderColor: showBookmarked ? GOLD : "rgba(200,168,118,0.18)",
            fontSize: 16,
            background: showBookmarked ? "rgba(200,168,118,0.12)" : INPUT_STYLE.background,
          }}
        >
          ★
        </button>
      </div>

      {unreadCount > 0 && !showBookmarked && (
        <div style={{
          fontSize: 8, color: GOLD_DIM, letterSpacing: 2, marginBottom: 10,
          fontFamily: MONO, textTransform: "uppercase",
        }}>
          {unreadCount} UNREAD
        </div>
      )}

      {allTags.length > 0 && (
        <div style={{
          display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 18,
        }}>
          {allTags.map((t) => {
            const active = activeTags.has(t);
            return (
              <button
                key={t}
                onClick={() => toggleTag(t)}
                style={{
                  fontFamily: MONO,
                  fontSize: 9,
                  letterSpacing: 1.5,
                  textTransform: "uppercase",
                  padding: "5px 10px",
                  borderRadius: 3,
                  cursor: "pointer",
                  transition: "all 0.15s",
                  background: active ? "rgba(200,168,118,0.18)" : "rgba(255,255,255,0.02)",
                  color: active ? GOLD : GOLD_DIM,
                  border: `0.5px solid ${active ? GOLD : GOLD_SOFT}`,
                  boxShadow: active ? "0 0 10px rgba(200,168,118,0.2)" : "none",
                }}
              >
                {t}
              </button>
            );
          })}
          {activeTags.size > 0 && (
            <button
              onClick={() => setActiveTags(new Set())}
              style={{
                fontFamily: MONO,
                fontSize: 9,
                letterSpacing: 1.5,
                textTransform: "uppercase",
                padding: "5px 10px",
                borderRadius: 3,
                cursor: "pointer",
                background: "transparent",
                color: TEXT_MUTE,
                border: "0.5px dashed rgba(154,148,136,0.3)",
              }}
            >
              clear
            </button>
          )}
        </div>
      )}

      {error && posts.length > 0 && (
        <div style={{
          fontSize: 10, color: "#C87E7E", fontFamily: MONO,
          marginBottom: 12, letterSpacing: 1,
        }}>
          REFRESH FAILED — SHOWING CACHED. ({error})
        </div>
      )}

      {filtered.length === 0 && posts.length > 0 && (
        <div style={{
          color: GOLD_DIM, fontSize: 10, letterSpacing: 2,
          fontFamily: MONO, padding: 40, textAlign: "center",
          ...PANEL,
          marginTop: 6,
        }}>
          <div style={{ marginBottom: 10, textTransform: "uppercase" }}>
            No matches for the current filter
          </div>
          <div style={{ fontSize: 9, color: TEXT_MUTE, marginBottom: 16 }}>
            {query && `"${query}"`}
            {query && activeTags.size > 0 && " · "}
            {activeTags.size > 0 && `tags: ${[...activeTags].join(", ")}`}
            {showBookmarked && " · bookmarks only"}
          </div>
          <button
            onClick={() => {
              setQuery("");
              setActiveTags(new Set());
              setShowBookmarked(false);
            }}
            style={{
              background: "rgba(200,168,118,0.08)",
              border: `0.5px solid ${GOLD}`,
              color: GOLD,
              fontSize: 9, letterSpacing: 2, fontFamily: MONO, cursor: "pointer",
              padding: "8px 16px", borderRadius: 4, textTransform: "uppercase",
            }}
          >
            ↻ CLEAR FILTERS
          </button>
        </div>
      )}

      {posts.length === 0 && (
        <div style={{
          color: GOLD_DIM, fontSize: 10, letterSpacing: 3,
          fontFamily: MONO, padding: 40, textAlign: "center",
        }}>NO POSTS YET</div>
      )}

      <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        {filtered.map((p, i) => (
          <PostCard
            key={p.id}
            post={p}
            onOpen={() => setSelected(p)}
            highlighted={i === listIndex}
            isRead={readIds.has(p.id)}
            isBookmarked={bookmarkIds.has(p.id)}
            onToggleBookmark={() => toggleBookmark(p.id)}
            query={query}
          />
        ))}
      </div>

      {filtered.length > 3 && (
        <div style={{
          marginTop: 22, fontSize: 8, color: TEXT_MUTE, letterSpacing: 1.5,
          fontFamily: MONO, textAlign: "center",
        }}>
          TIP: J/K TO NAVIGATE · ENTER TO OPEN · / TO SEARCH · ESC TO CLOSE
        </div>
      )}

      {posts.length > 0 && (
        <StatsFooter
          posts={posts}
          readIds={readIds}
          onExport={exportAllPosts}
          feedUrl="https://lgjtjsdelqafseakofxo.supabase.co/storage/v1/object/public/feeds/peptide-blog.xml"
        />
      )}

      {palette}
      <ToastStack toasts={toasts} />
    </div>
  );
}

// ============================================================
// Command palette (Task 68) — cmd+k quick jump
// ============================================================
function CommandPalette({ posts, onSelect, onClose }) {
  const [q, setQ] = useState("");
  const [idx, setIdx] = useState(0);
  const inputRef = useRef(null);

  useEffect(() => { inputRef.current?.focus(); }, []);

  const results = useMemo(() => {
    const query = q.trim().toLowerCase();
    if (!query) return posts.slice(0, 20);
    return posts
      .filter((p) => {
        const hay = [
          p.title,
          p.excerpt,
          (p.tags || []).join(" "),
          (p.sources || []).join(" "),
        ].join(" ").toLowerCase();
        return hay.includes(query);
      })
      .slice(0, 20);
  }, [posts, q]);

  useEffect(() => { setIdx(0); }, [q]);

  const onKey = (e) => {
    if (e.key === "Escape") {
      e.preventDefault();
      onClose();
    } else if (e.key === "ArrowDown" || (e.ctrlKey && e.key === "n")) {
      e.preventDefault();
      setIdx((i) => Math.min(results.length - 1, i + 1));
    } else if (e.key === "ArrowUp" || (e.ctrlKey && e.key === "p")) {
      e.preventDefault();
      setIdx((i) => Math.max(0, i - 1));
    } else if (e.key === "Enter") {
      if (results[idx]) {
        e.preventDefault();
        onSelect(results[idx]);
      }
    }
  };

  return (
    <div
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(0,0,0,0.6)",
        backdropFilter: "blur(6px)",
        WebkitBackdropFilter: "blur(6px)",
        zIndex: 200,
        display: "flex",
        alignItems: "flex-start",
        justifyContent: "center",
        paddingTop: "12vh",
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          ...PANEL,
          width: "min(520px, 92vw)",
          maxHeight: "70vh",
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
        }}
      >
        <input
          ref={inputRef}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={onKey}
          placeholder="Jump to post…"
          style={{
            background: "transparent",
            border: "none",
            borderBottom: `0.5px solid ${GOLD_SOFT}`,
            color: TEXT,
            padding: "14px 18px",
            fontSize: 14,
            fontFamily: MONO,
            outline: "none",
          }}
        />
        <div style={{
          flex: 1, overflowY: "auto", padding: 8,
        }}>
          {results.length === 0 && (
            <div style={{
              padding: 20, color: GOLD_DIM, fontSize: 10, letterSpacing: 2,
              fontFamily: MONO, textAlign: "center",
            }}>
              NO MATCHES
            </div>
          )}
          {results.map((p, i) => (
            <button
              key={p.id}
              onClick={() => onSelect(p)}
              onMouseEnter={() => setIdx(i)}
              style={{
                display: "block",
                width: "100%",
                textAlign: "left",
                padding: "10px 12px",
                background: i === idx ? "rgba(200,168,118,0.1)" : "transparent",
                border: "none",
                borderRadius: 4,
                color: TEXT,
                fontFamily: MONO,
                fontSize: 12,
                cursor: "pointer",
                transition: "background 0.1s",
              }}
            >
              <div style={{
                fontSize: 8, color: GOLD_DIM, letterSpacing: 1.5,
                marginBottom: 2, textTransform: "uppercase",
              }}>
                {new Date(p.published_at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}
              </div>
              <div style={{
                color: i === idx ? GOLD : TEXT,
                fontWeight: i === idx ? 700 : 500,
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
              }}>
                {p.title}
              </div>
            </button>
          ))}
        </div>
        <div style={{
          borderTop: `0.5px solid ${GOLD_SOFT}`,
          padding: "8px 14px",
          fontSize: 8, letterSpacing: 1.5, color: TEXT_MUTE,
          fontFamily: MONO, textTransform: "uppercase",
          display: "flex", gap: 12,
        }}>
          <span>↑↓ NAVIGATE</span>
          <span>↵ OPEN</span>
          <span>ESC CLOSE</span>
        </div>
      </div>
    </div>
  );
}

// ============================================================
// Stats footer with sparkline + reading goal + export (Tasks 29, 44, 50, 53)
// ============================================================
function StatsFooter({ posts, readIds, onExport, feedUrl }) {
  const stats = useMemo(() => {
    const pmids = new Set();
    const pmidCounts = new Map();
    let newest = 0;
    let oldest = Infinity;
    const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
    let last7Total = 0;
    let last7Read = 0;
    for (const p of posts) {
      for (const s of p.sources || []) {
        const key = String(s);
        pmids.add(key);
        pmidCounts.set(key, (pmidCounts.get(key) || 0) + 1);
      }
      const t = new Date(p.published_at).getTime();
      if (t > newest) newest = t;
      if (t < oldest) oldest = t;
      if (t >= weekAgo) {
        last7Total += 1;
        if (readIds?.has(p.id)) last7Read += 1;
      }
    }

    // Find the most-cited PMID (only meaningful when count > 1)
    let topPmid = null;
    let topCount = 1;
    for (const [pmid, count] of pmidCounts) {
      if (count > topCount) {
        topPmid = pmid;
        topCount = count;
      }
    }

    return {
      posts: posts.length,
      pmids: pmids.size,
      newest: newest ? fmtDate(new Date(newest).toISOString()) : "—",
      oldest: oldest !== Infinity ? fmtDate(new Date(oldest).toISOString()) : "—",
      last7Total,
      last7Read,
      topPmid,
      topCount,
    };
  }, [posts, readIds]);

  const [rssCopied, setRssCopied] = useState(false);
  const copyRss = async () => {
    if (!feedUrl) return;
    try {
      await navigator.clipboard.writeText(feedUrl);
      setRssCopied(true);
      setTimeout(() => setRssCopied(false), 1800);
    } catch {
      // fallback — open in new tab
      window.open(feedUrl, "_blank", "noopener");
    }
  };

  // Post cadence: last 12 weeks, count of posts per week
  const sparkline = useMemo(() => {
    const WEEKS = 12;
    const now = Date.now();
    const msPerWeek = 7 * 24 * 60 * 60 * 1000;
    const buckets = new Array(WEEKS).fill(0);
    for (const p of posts) {
      const t = new Date(p.published_at).getTime();
      const weeksAgo = Math.floor((now - t) / msPerWeek);
      if (weeksAgo >= 0 && weeksAgo < WEEKS) {
        buckets[WEEKS - 1 - weeksAgo] += 1;
      }
    }
    return buckets;
  }, [posts]);

  return (
    <div style={{
      marginTop: 32,
      paddingTop: 16,
      borderTop: "0.5px solid rgba(200, 168, 118, 0.15)",
      fontFamily: MONO,
    }}>
      <div style={{
        fontSize: 9, color: TEXT_MUTE, letterSpacing: 1.5,
        textTransform: "uppercase", display: "flex", gap: 12,
        flexWrap: "wrap", justifyContent: "center", marginBottom: 14,
      }}>
        <span>{stats.posts} POSTS</span>
        <span>·</span>
        <span>{stats.pmids} UNIQUE PMIDs</span>
        <span>·</span>
        <span>NEWEST {stats.newest}</span>
        <span>·</span>
        <span>OLDEST {stats.oldest}</span>
      </div>
      <Sparkline data={sparkline} />
      <div style={{
        fontSize: 8, color: TEXT_MUTE, letterSpacing: 1.5,
        textTransform: "uppercase", textAlign: "center", marginTop: 6,
      }}>
        POSTS PER WEEK · LAST 12 WEEKS
      </div>

      {stats.last7Total > 0 && (
        <div style={{
          marginTop: 18,
          fontSize: 9, color: GOLD_DIM, letterSpacing: 1.5,
          textTransform: "uppercase", textAlign: "center",
        }}>
          READING GOAL · {stats.last7Read} of {stats.last7Total} POSTS READ THIS WEEK
          <div style={{
            marginTop: 6,
            height: 3,
            background: "rgba(200,168,118,0.1)",
            borderRadius: 1.5,
            maxWidth: 220,
            marginLeft: "auto",
            marginRight: "auto",
            overflow: "hidden",
          }}>
            <div style={{
              width: `${Math.round((stats.last7Read / stats.last7Total) * 100)}%`,
              height: "100%",
              background: "linear-gradient(90deg, #C8A876 0%, #A8884E 100%)",
              boxShadow: "0 0 8px rgba(200,168,118,0.4)",
              transition: "width 0.3s",
            }} />
          </div>
        </div>
      )}

      {stats.topPmid && (
        <div style={{
          marginTop: 14, fontSize: 9, color: GOLD_DIM, letterSpacing: 1.5,
          textAlign: "center", textTransform: "uppercase",
        }}>
          MOST CITED PAPER ·{" "}
          <a
            href={`https://pubmed.ncbi.nlm.nih.gov/${stats.topPmid}/`}
            target="_blank"
            rel="noreferrer"
            style={{ color: GOLD, textDecoration: "underline", textDecorationColor: "rgba(200,168,118,0.4)" }}
          >
            PMID {stats.topPmid}
          </a>
          {" "}· {stats.topCount} POSTS
        </div>
      )}

      <div style={{
        marginTop: 18, display: "flex", justifyContent: "center", gap: 8, flexWrap: "wrap",
      }}>
        {onExport && (
          <button
            onClick={onExport}
            style={{
              background: "rgba(255,255,255,0.02)",
              border: `0.5px solid ${GOLD_SOFT}`,
              color: GOLD_DIM,
              fontSize: 8, letterSpacing: 2, fontFamily: MONO, cursor: "pointer",
              padding: "6px 14px",
              borderRadius: 4,
              textTransform: "uppercase",
              transition: "all 0.15s",
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.color = GOLD;
              e.currentTarget.style.borderColor = GOLD;
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.color = GOLD_DIM;
              e.currentTarget.style.borderColor = GOLD_SOFT;
            }}
          >
            ⬇ EXPORT JSON
          </button>
        )}
        {feedUrl && (
          <button
            onClick={copyRss}
            title={feedUrl}
            style={{
              background: rssCopied ? "rgba(126, 184, 164, 0.08)" : "rgba(255,255,255,0.02)",
              border: `0.5px solid ${rssCopied ? "#7EB8A4" : GOLD_SOFT}`,
              color: rssCopied ? "#7EB8A4" : GOLD_DIM,
              fontSize: 8, letterSpacing: 2, fontFamily: MONO, cursor: "pointer",
              padding: "6px 14px",
              borderRadius: 4,
              textTransform: "uppercase",
              transition: "all 0.15s",
            }}
          >
            {rssCopied ? "✓ RSS URL COPIED" : "📡 COPY RSS URL"}
          </button>
        )}
      </div>
    </div>
  );
}

// ============================================================
// Sparkline — minimal inline SVG
// ============================================================
function Sparkline({ data }) {
  if (!data || data.length === 0) return null;
  const w = 240;
  const h = 28;
  const pad = 2;
  const max = Math.max(1, ...data);
  const stepX = (w - pad * 2) / Math.max(1, data.length - 1);
  const points = data
    .map((v, i) => {
      const x = pad + i * stepX;
      const y = h - pad - ((v / max) * (h - pad * 2));
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");

  // Area fill polygon
  const areaPoints =
    `${pad},${h - pad} ` + points + ` ${w - pad},${h - pad}`;

  return (
    <div style={{ display: "flex", justifyContent: "center" }}>
      <svg
        width={w}
        height={h}
        viewBox={`0 0 ${w} ${h}`}
        style={{ display: "block" }}
      >
        <defs>
          <linearGradient id="spark-gold" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#C8A876" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#C8A876" stopOpacity="0" />
          </linearGradient>
        </defs>
        <polygon points={areaPoints} fill="url(#spark-gold)" />
        <polyline
          points={points}
          fill="none"
          stroke="#C8A876"
          strokeWidth="1"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        {data.map((v, i) => {
          if (v === 0) return null;
          const x = pad + i * stepX;
          const y = h - pad - ((v / max) * (h - pad * 2));
          return <circle key={i} cx={x} cy={y} r="1.5" fill="#C8A876" />;
        })}
      </svg>
    </div>
  );
}

// ============================================================
// Offline indicator (Task 31)
// ============================================================
function OfflinePill() {
  return (
    <div style={{
      display: "inline-flex",
      alignItems: "center",
      gap: 6,
      padding: "8px 12px",
      marginBottom: 14,
      background: "rgba(200, 126, 126, 0.08)",
      border: "0.5px solid rgba(200, 126, 126, 0.35)",
      borderRadius: 4,
      fontFamily: MONO,
      fontSize: 9,
      letterSpacing: 2,
      color: "#C87E7E",
      textTransform: "uppercase",
    }}>
      <span style={{
        display: "inline-block",
        width: 6, height: 6, borderRadius: "50%",
        background: "#C87E7E",
        boxShadow: "0 0 8px #C87E7E",
      }} />
      Offline · Showing Cached
    </div>
  );
}

// ============================================================
// Agent run status pill
// ============================================================
function AgentRunPill({ run }) {
  const colors = STATUS_COLORS[run.status] || STATUS_COLORS.unknown;
  const when = relativeTime(run.finished_at || run.started_at);
  const summary = run.status === "success"
    ? `${run.papers_used || 0} papers drafted`
    : run.status === "error"
    ? (run.error || "unknown error")
    : run.status === "skipped_empty"
    ? "no new papers"
    : run.status;

  return (
    <div style={{
      display: "inline-flex",
      alignItems: "center",
      gap: 10,
      padding: "8px 12px",
      marginBottom: 14,
      background: colors.bg,
      border: `0.5px solid ${colors.border}`,
      borderRadius: 4,
      fontFamily: MONO,
      fontSize: 9,
      letterSpacing: 1,
      color: colors.text,
    }}>
      <span style={{
        display: "inline-block",
        width: 6,
        height: 6,
        borderRadius: "50%",
        background: colors.text,
        boxShadow: `0 0 8px ${colors.text}`,
      }} />
      <span style={{ letterSpacing: 2, textTransform: "uppercase" }}>AGENT</span>
      <span style={{ color: TEXT_MUTE }}>·</span>
      <span>{run.status.toUpperCase()}</span>
      <span style={{ color: TEXT_MUTE }}>·</span>
      <span>{when}</span>
      <span style={{ color: TEXT_MUTE }}>·</span>
      <span style={{ textTransform: "none", color: colors.text, letterSpacing: 0.5 }}>
        {summary}
      </span>
    </div>
  );
}

// ============================================================
// List card
// ============================================================
function PostCard({ post, onOpen, highlighted = false, isRead = false, isBookmarked = false, onToggleBookmark, query = "" }) {
  const minutes = readingMinutes(post.content);
  const ref = useRef(null);
  const ageDays = Math.floor(
    (Date.now() - new Date(post.published_at).getTime()) / (1000 * 60 * 60 * 24)
  );
  const isStale = ageDays > 30;

  // When keyboard cursor lands on this card, scroll it into view
  useEffect(() => {
    if (highlighted && ref.current) {
      ref.current.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }
  }, [highlighted]);

  return (
    <div style={{ position: "relative" }}>
      <button
        ref={ref}
        onClick={onOpen}
        style={{
          ...PANEL,
          padding: 18,
          paddingRight: 44, // leave room for bookmark button
          textAlign: "left",
          cursor: "pointer",
          color: TEXT,
          fontFamily: MONO,
          width: "100%",
          opacity: isRead ? 0.72 : 1,
          borderColor: highlighted ? GOLD : "rgba(200, 168, 118, 0.28)",
          boxShadow: highlighted
            ? "0 4px 14px rgba(0,0,0,0.5), 0 0 0 1px rgba(200,168,118,0.4), inset 0 0.5px 0 rgba(255,255,255,0.08)"
            : "0 4px 14px rgba(0,0,0,0.5), inset 0 0.5px 0 rgba(255,255,255,0.08)",
          transition: "box-shadow 0.15s, border-color 0.15s, opacity 0.15s",
        }}
      >
        {!isRead && (
          <div style={{
            position: "absolute", top: 14, left: 6,
            width: 4, height: 4, borderRadius: "50%",
            background: GOLD,
            boxShadow: `0 0 6px ${GOLD}`,
          }} />
        )}
      <div style={{
        fontSize: 9, color: GOLD_DIM, letterSpacing: 2, marginBottom: 6,
        display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center",
      }}>
        <span>{fmtDate(post.published_at)}</span>
        <span style={{
          color: TEXT_MUTE,
          textTransform: "uppercase",
          fontSize: 8,
          letterSpacing: 1.5,
          padding: "1px 6px",
          border: `0.5px solid rgba(154,148,136,0.3)`,
          borderRadius: 3,
        }}>{relativeTime(post.published_at).toUpperCase()}</span>
        {isStale && (
          <span style={{
            color: "#9A9488",
            textTransform: "uppercase",
            fontSize: 8,
            letterSpacing: 1.5,
            padding: "1px 6px",
            border: "0.5px dashed rgba(154,148,136,0.35)",
            borderRadius: 3,
          }}>STALE</span>
        )}
        {post.sources?.length > 0 && <span>· {post.sources.length} SOURCES</span>}
        <span>· {minutes} MIN READ</span>
      </div>

      <div style={{
        fontSize: 16, color: GOLD, fontWeight: 700,
        lineHeight: 1.3, marginBottom: 8,
      }}>
        {highlightMatches(post.title, query)}
      </div>

      {post.excerpt && (
        <div style={{ fontSize: 12, color: TEXT_SOFT, lineHeight: 1.5 }}>
          {highlightMatches(stripMarkdown(post.excerpt), query)}
        </div>
      )}

      {post.tags?.length > 0 && (
        <div style={{ display: "flex", gap: 6, marginTop: 10, flexWrap: "wrap" }}>
          {post.tags.map((t) => (
            <span key={t} style={{
              fontSize: 8, letterSpacing: 1.5, color: GOLD_DIM,
              border: `0.5px solid ${GOLD_SOFT}`,
              borderRadius: 3, padding: "3px 7px", textTransform: "uppercase",
            }}>{t}</span>
          ))}
        </div>
      )}
      </button>

      {/* Bookmark star — absolute-positioned over the card */}
      <button
        onClick={(e) => {
          e.stopPropagation();
          onToggleBookmark?.();
        }}
        aria-label={isBookmarked ? "Remove bookmark" : "Add bookmark"}
        style={{
          position: "absolute",
          top: 10,
          right: 10,
          width: 30,
          height: 30,
          background: "transparent",
          border: "none",
          cursor: "pointer",
          color: isBookmarked ? GOLD : "rgba(154,148,136,0.4)",
          fontSize: 16,
          padding: 0,
          transition: "color 0.15s, transform 0.15s",
        }}
        onMouseEnter={(e) => { e.currentTarget.style.transform = "scale(1.15)"; }}
        onMouseLeave={(e) => { e.currentTarget.style.transform = "scale(1)"; }}
      >
        ★
      </button>
    </div>
  );
}

// ============================================================
// Post detail
// ============================================================
function PostDetail({ post, prev, next, onBack, onSelect }) {
  const scrollRef = useRef(null);
  const [progress, setProgress] = useState(0);
  const [showTop, setShowTop] = useState(false);
  const [copied, setCopied] = useState(false);
  const [focusMode, setFocusMode] = useState(false);
  const narrow = useIsNarrow();

  // F key toggles focus mode (when not typing in an input)
  useEffect(() => {
    const onKey = (e) => {
      const t = e.target;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA")) return;
      if (e.key === "f" || e.key === "F") {
        e.preventDefault();
        setFocusMode((f) => !f);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Extract h2 headings from the post body for an in-post table of contents
  const headings = useMemo(() => {
    const out = [];
    const seen = new Set();
    const lines = (post.content || "").split("\n");
    for (const line of lines) {
      const mm = /^## (.+?)\s*$/.exec(line);
      if (!mm) continue;
      const text = mm[1].trim();
      let id = headingSlug(text);
      // Dedupe if two headings slugify to the same thing
      let n = 1;
      while (seen.has(id)) {
        n += 1;
        id = `${headingSlug(text)}-${n}`;
      }
      seen.add(id);
      out.push({ id, text });
    }
    return out;
  }, [post.content]);

  const scrollToHeading = (id) => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const copyLink = async () => {
    try {
      const url = `${window.location.origin}${window.location.pathname}#blog/${encodeURIComponent(post.slug)}`;
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
      } else {
        // Fallback for old browsers / file:// contexts
        const ta = document.createElement("textarea");
        ta.value = url;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        document.body.removeChild(ta);
      }
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // clipboard denied — silently no-op
    }
  };

  const downloadMarkdown = () => {
    // Reconstruct a proper markdown file with frontmatter
    const frontmatter = [
      "---",
      `title: ${JSON.stringify(post.title || "")}`,
      `date: ${(post.published_at || "").slice(0, 10)}`,
      `tags: [${(post.tags || []).map((t) => JSON.stringify(t)).join(", ")}]`,
      `sources: [${(post.sources || []).join(", ")}]`,
      `excerpt: ${JSON.stringify(post.excerpt || "")}`,
      "---",
      "",
    ].join("\n");
    const full = frontmatter + (post.content || "");

    const blob = new Blob([full], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${post.slug || "post"}.md`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 500);
  };

  // Scroll to top when entering detail view
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "auto" });
  }, [post.id]);

  // Reading progress + back-to-top visibility
  useEffect(() => {
    const onScroll = () => {
      const h = document.documentElement;
      const max = (h.scrollHeight - h.clientHeight) || 1;
      const pct = Math.min(1, Math.max(0, h.scrollTop / max));
      setProgress(pct);
      setShowTop(h.scrollTop > 600);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const minutes = readingMinutes(post.content);
  const pubmedUrl = (pmid) => `https://pubmed.ncbi.nlm.nih.gov/${pmid}/`;

  return (
    <div ref={scrollRef}>
      {/* Reading progress bar */}
      <div style={{
        position: "fixed", top: 0, left: 0, right: 0, height: 2,
        background: "transparent", zIndex: 50, pointerEvents: "none",
      }}>
        <div style={{
          height: "100%",
          width: `${progress * 100}%`,
          background: `linear-gradient(90deg, #C8A876 0%, #A8884E 100%)`,
          boxShadow: "0 0 10px rgba(200,168,118,0.6)",
          transition: "width 0.08s linear",
        }} />
      </div>

      <div style={{
        display: "flex", alignItems: "center", justifyContent: "space-between",
        marginBottom: 18, gap: 10, flexWrap: "wrap",
      }}>
        <button
          onClick={onBack}
          style={{
            background: "none", border: "none", color: GOLD_DIM,
            fontSize: 10, letterSpacing: 2, fontFamily: MONO, cursor: "pointer",
            padding: 0,
            opacity: focusMode ? 0.3 : 1,
            transition: "opacity 0.2s",
          }}
        >
          ← BACK TO POSTS
        </button>
        <div style={{ display: "flex", gap: 6 }}>
          <button
            onClick={downloadMarkdown}
            title="Download this post as a .md file"
            style={{
              background: "rgba(255,255,255,0.02)",
              backdropFilter: "blur(24px)",
              WebkitBackdropFilter: "blur(24px)",
              border: `0.5px solid ${GOLD_SOFT}`,
              color: GOLD_DIM,
              fontSize: 9, letterSpacing: 2, fontFamily: MONO, cursor: "pointer",
              padding: "6px 12px",
              borderRadius: 4,
              textTransform: "uppercase",
              transition: "all 0.15s",
            }}
            onMouseEnter={(e) => { e.currentTarget.style.color = GOLD; e.currentTarget.style.borderColor = GOLD; }}
            onMouseLeave={(e) => { e.currentTarget.style.color = GOLD_DIM; e.currentTarget.style.borderColor = GOLD_SOFT; }}
          >
            ⬇ .MD
          </button>
          <button
            onClick={copyLink}
            style={{
              background: "rgba(255,255,255,0.02)",
              backdropFilter: "blur(24px)",
              WebkitBackdropFilter: "blur(24px)",
              border: `0.5px solid ${copied ? "#7EB8A4" : GOLD_SOFT}`,
              color: copied ? "#7EB8A4" : GOLD_DIM,
              fontSize: 9, letterSpacing: 2, fontFamily: MONO, cursor: "pointer",
              padding: "6px 12px",
              borderRadius: 4,
              textTransform: "uppercase",
              transition: "all 0.15s",
            }}
          >
            {copied ? "COPIED ✓" : "COPY LINK"}
          </button>
        </div>
      </div>

      <div style={{
        fontSize: 9, color: GOLD_DIM, letterSpacing: 2, marginBottom: 10,
        display: "flex", gap: 12, flexWrap: "wrap",
      }}>
        <span>{fmtDate(post.published_at, true)}</span>
        {post.sources?.length > 0 && <span>· {post.sources.length} SOURCES</span>}
        <span>· {minutes} MIN READ</span>
      </div>

      <h1 style={{
        fontSize: narrow ? 18 : 22, color: GOLD, fontWeight: 700,
        lineHeight: 1.25, marginTop: 0, marginBottom: 20, fontFamily: MONO,
      }}>
        {post.title}
      </h1>

      {/* In-post table of contents (Task 61) */}
      {headings.length >= 3 && !focusMode && (
        <div style={{
          ...PANEL,
          padding: "14px 18px",
          marginBottom: 22,
          fontFamily: MONO,
        }}>
          <div style={{
            fontSize: 8, color: GOLD_DIM, letterSpacing: 2,
            textTransform: "uppercase", marginBottom: 10,
          }}>
            In This Post
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            {headings.map((h) => (
              <button
                key={h.id}
                onClick={() => scrollToHeading(h.id)}
                style={{
                  background: "none",
                  border: "none",
                  color: GOLD_DIM,
                  cursor: "pointer",
                  padding: "4px 0",
                  textAlign: "left",
                  fontFamily: MONO,
                  fontSize: 11,
                  letterSpacing: 0.5,
                  transition: "color 0.15s",
                }}
                onMouseEnter={(e) => { e.currentTarget.style.color = GOLD; }}
                onMouseLeave={(e) => { e.currentTarget.style.color = GOLD_DIM; }}
              >
                → {h.text}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Source pills — clickable PMIDs (hidden in focus mode) */}
      {post.sources?.length > 0 && !focusMode && (
        <div style={{ marginBottom: 22 }}>
          <div style={{
            fontSize: 8, color: TEXT_MUTE, letterSpacing: 2, marginBottom: 8,
            textTransform: "uppercase",
          }}>Sources</div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            {post.sources.map((pmid) => (
              <a
                key={pmid}
                href={pubmedUrl(pmid)}
                target="_blank"
                rel="noreferrer"
                style={{
                  fontSize: 9,
                  fontFamily: MONO,
                  letterSpacing: 1,
                  color: GOLD_DIM,
                  background: "rgba(200,168,118,0.06)",
                  border: `0.5px solid ${GOLD_SOFT}`,
                  borderRadius: 3,
                  padding: "4px 8px",
                  textDecoration: "none",
                  transition: "all 0.15s",
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.color = GOLD;
                  e.currentTarget.style.borderColor = GOLD;
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.color = GOLD_DIM;
                  e.currentTarget.style.borderColor = GOLD_SOFT;
                }}
              >
                PMID {pmid}
              </a>
            ))}
          </div>
        </div>
      )}

      <div style={{
        ...PANEL,
        padding: narrow ? "20px 16px" : "28px 26px",
        color: TEXT_SOFT,
        fontFamily: MONO,
        fontSize: narrow ? 12 : 13,
        lineHeight: 1.8,
        maxWidth: 760,
      }}>
        <Suspense fallback={
          <div style={{
            color: GOLD_DIM, fontSize: 10, letterSpacing: 3, fontFamily: MONO,
            padding: 20, textAlign: "center",
          }}>
            LOADING RENDERER…
          </div>
        }>
        <ReactMarkdown
          components={{
            h1: () => null,
            h2: ({ children }) => {
              const text = childrenToText(children);
              const id = headingSlug(text);
              return (
                <h2 id={id} style={{
                  fontSize: 11, color: GOLD, letterSpacing: 2.5, textTransform: "uppercase",
                  marginTop: 36, marginBottom: 14, paddingBottom: 10,
                  borderBottom: `0.5px solid ${GOLD_SOFT}`,
                  fontWeight: 700,
                  scrollMarginTop: 20,
                }}>{children}</h2>
              );
            },
            h3: ({ children }) => (
              <h3 style={{
                fontSize: 15, color: TEXT, fontWeight: 700,
                marginTop: 28, marginBottom: 12, lineHeight: 1.35,
              }}>{children}</h3>
            ),
            p: ({ children }) => (
              <p style={{ marginBottom: 18, color: TEXT_SOFT }}>{children}</p>
            ),
            a: ({ children, href }) => (
              <a href={href} target="_blank" rel="noreferrer" style={{
                color: GOLD,
                textDecoration: "underline",
                textDecorationColor: "rgba(200,168,118,0.45)",
                textUnderlineOffset: 2,
              }}>{children}</a>
            ),
            strong: ({ children }) => (
              <strong style={{ color: TEXT, fontWeight: 700 }}>{children}</strong>
            ),
            em: ({ children }) => (
              <em style={{ color: GOLD, fontStyle: "italic" }}>{children}</em>
            ),
            ol: ({ children }) => (
              <ol style={{ paddingLeft: 22, color: TEXT_SOFT, marginBottom: 18 }}>{children}</ol>
            ),
            ul: ({ children }) => (
              <ul style={{ paddingLeft: 22, color: TEXT_SOFT, marginBottom: 18 }}>{children}</ul>
            ),
            li: ({ children }) => (
              <li style={{ marginBottom: 8 }}>{children}</li>
            ),
            hr: () => (
              <hr style={{
                border: "none",
                borderTop: `0.5px solid ${GOLD_SOFT}`,
                margin: "32px 0",
              }} />
            ),
            code: ({ children }) => (
              <code style={{
                background: "rgba(200,168,118,0.08)",
                border: "0.5px solid rgba(200,168,118,0.15)",
                borderRadius: 3,
                padding: "1px 5px",
                fontSize: 12,
                color: GOLD,
              }}>{children}</code>
            ),
          }}
        >
          {post.content}
        </ReactMarkdown>
        </Suspense>
      </div>

      {/* Prev/next navigation — stack vertically on narrow screens */}
      {(prev || next) && !focusMode && (
        <div style={{
          display: "flex",
          gap: 12,
          marginTop: 28,
          flexWrap: "wrap",
          flexDirection: narrow ? "column" : "row",
        }}>
          {prev ? (
            <NeighborLink label="← NEWER" post={prev} onSelect={onSelect} />
          ) : <div style={{ flex: 1 }} />}
          {next ? (
            <NeighborLink label="OLDER →" post={next} onSelect={onSelect} align="right" />
          ) : <div style={{ flex: 1 }} />}
        </div>
      )}

      {focusMode && (
        <div style={{
          position: "fixed", top: 12, right: 16,
          fontSize: 8, color: GOLD_DIM, letterSpacing: 2, fontFamily: MONO,
          textTransform: "uppercase", zIndex: 50, pointerEvents: "none",
        }}>
          FOCUS MODE · PRESS F TO EXIT
        </div>
      )}

      {/* Back-to-top floater */}
      <button
        onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
        aria-label="Back to top"
        style={{
          position: "fixed",
          bottom: 24,
          right: 24,
          width: 44,
          height: 44,
          borderRadius: "50%",
          border: `0.5px solid ${GOLD_SOFT}`,
          background: "rgba(30,30,36,0.88)",
          backdropFilter: "blur(24px) saturate(180%)",
          WebkitBackdropFilter: "blur(24px) saturate(180%)",
          color: GOLD,
          fontSize: 18,
          fontFamily: MONO,
          cursor: "pointer",
          opacity: showTop ? 1 : 0,
          pointerEvents: showTop ? "auto" : "none",
          transition: "opacity 0.2s",
          boxShadow: "0 6px 18px rgba(0,0,0,0.5)",
          zIndex: 100,
        }}
      >
        ↑
      </button>
    </div>
  );
}

// ============================================================
// Neighbor link (prev/next at bottom of post)
// ============================================================
function NeighborLink({ label, post, onSelect, align = "left" }) {
  return (
    <button
      onClick={() => onSelect(post)}
      style={{
        ...PANEL,
        flex: 1,
        minWidth: 0,
        padding: "14px 16px",
        textAlign: align,
        cursor: "pointer",
        fontFamily: MONO,
        color: TEXT,
        transition: "border-color 0.15s",
      }}
      onMouseEnter={(e) => { e.currentTarget.style.borderColor = GOLD; }}
      onMouseLeave={(e) => { e.currentTarget.style.borderColor = GOLD_SOFT; }}
    >
      <div style={{
        fontSize: 8, color: GOLD_DIM, letterSpacing: 2, marginBottom: 4,
      }}>{label}</div>
      <div style={{
        fontSize: 12, color: GOLD, fontWeight: 700,
        lineHeight: 1.3,
        whiteSpace: "nowrap",
        overflow: "hidden",
        textOverflow: "ellipsis",
      }}>
        {post.title}
      </div>
    </button>
  );
}
