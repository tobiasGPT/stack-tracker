import { useEffect, useMemo, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import { supabase } from "../lib/supabase";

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

// ============================================================
// Root component
// ============================================================
export default function BlogView() {
  const cached = loadCache();

  const [posts, setPosts]           = useState(cached?.posts || []);
  const [loading, setLoading]       = useState(!cached);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError]           = useState(null);
  const [selected, setSelected]     = useState(null);
  const [query, setQuery]           = useState("");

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

  // Filter for list view
  const filtered = useMemo(() => {
    if (!query.trim()) return posts;
    const q = query.trim().toLowerCase();
    return posts.filter((p) => {
      const haystack = [
        p.title,
        p.excerpt,
        (p.tags || []).join(" "),
        (p.sources || []).join(" "),
      ].join(" ").toLowerCase();
      return haystack.includes(q);
    });
  }, [posts, query]);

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

  if (selected) {
    return <PostDetail post={selected} onBack={() => setSelected(null)} />;
  }

  return (
    <div>
      <div style={{
        display: "flex", alignItems: "center", justifyContent: "space-between",
        marginBottom: 16,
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

      <div style={{ marginBottom: 18 }}>
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search posts by title, tag, or PMID…"
          style={INPUT_STYLE}
        />
      </div>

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
          color: GOLD_DIM, fontSize: 10, letterSpacing: 3,
          fontFamily: MONO, padding: 40, textAlign: "center",
        }}>NO MATCHES</div>
      )}

      {posts.length === 0 && (
        <div style={{
          color: GOLD_DIM, fontSize: 10, letterSpacing: 3,
          fontFamily: MONO, padding: 40, textAlign: "center",
        }}>NO POSTS YET</div>
      )}

      <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        {filtered.map((p) => (
          <PostCard key={p.id} post={p} onOpen={() => setSelected(p)} />
        ))}
      </div>
    </div>
  );
}

// ============================================================
// List card
// ============================================================
function PostCard({ post, onOpen }) {
  const minutes = readingMinutes(post.content);
  return (
    <button
      onClick={onOpen}
      style={{
        ...PANEL,
        padding: 18,
        textAlign: "left",
        cursor: "pointer",
        color: TEXT,
        fontFamily: MONO,
        width: "100%",
      }}
    >
      <div style={{
        fontSize: 9, color: GOLD_DIM, letterSpacing: 2, marginBottom: 6,
        display: "flex", gap: 12, flexWrap: "wrap",
      }}>
        <span>{fmtDate(post.published_at)}</span>
        {post.sources?.length > 0 && <span>· {post.sources.length} SOURCES</span>}
        <span>· {minutes} MIN READ</span>
      </div>

      <div style={{
        fontSize: 16, color: GOLD, fontWeight: 700,
        lineHeight: 1.3, marginBottom: 8,
      }}>
        {post.title}
      </div>

      {post.excerpt && (
        <div style={{ fontSize: 12, color: TEXT_SOFT, lineHeight: 1.5 }}>
          {stripMarkdown(post.excerpt)}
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
  );
}

// ============================================================
// Post detail
// ============================================================
function PostDetail({ post, onBack }) {
  const scrollRef = useRef(null);
  const [progress, setProgress] = useState(0);
  const [showTop, setShowTop] = useState(false);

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

      <button
        onClick={onBack}
        style={{
          background: "none", border: "none", color: GOLD_DIM,
          fontSize: 10, letterSpacing: 2, fontFamily: MONO, cursor: "pointer",
          marginBottom: 18, padding: 0,
        }}
      >
        ← BACK TO POSTS
      </button>

      <div style={{
        fontSize: 9, color: GOLD_DIM, letterSpacing: 2, marginBottom: 10,
        display: "flex", gap: 12, flexWrap: "wrap",
      }}>
        <span>{fmtDate(post.published_at, true)}</span>
        {post.sources?.length > 0 && <span>· {post.sources.length} SOURCES</span>}
        <span>· {minutes} MIN READ</span>
      </div>

      <h1 style={{
        fontSize: 22, color: GOLD, fontWeight: 700,
        lineHeight: 1.25, marginTop: 0, marginBottom: 20, fontFamily: MONO,
      }}>
        {post.title}
      </h1>

      {/* Source pills — clickable PMIDs */}
      {post.sources?.length > 0 && (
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
        padding: "28px 26px",
        color: TEXT_SOFT,
        fontFamily: MONO,
        fontSize: 13,
        lineHeight: 1.8,
        maxWidth: 760,
      }}>
        <ReactMarkdown
          components={{
            h1: () => null,
            h2: ({ children }) => (
              <h2 style={{
                fontSize: 11, color: GOLD, letterSpacing: 2.5, textTransform: "uppercase",
                marginTop: 36, marginBottom: 14, paddingBottom: 10,
                borderBottom: `0.5px solid ${GOLD_SOFT}`,
                fontWeight: 700,
              }}>{children}</h2>
            ),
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
      </div>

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
