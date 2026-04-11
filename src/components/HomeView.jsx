// Home Dashboard — the main view after opening Stack Tracker
// Shows the active protocol, today's pins, cycle progress, AI suggestions

import { useState, useEffect } from "react";
import {
  getProtocol,
  saveProtocol,
  EXAMPLE_PROTOCOL,
  getCycleWeek,
  getCycleDay,
  getProgressPercent,
  getRemainingDays,
  getTodaysScheduledPins,
  getWeekSchedule,
  getAiSuggestions,
  DAY_LABELS,
} from "../lib/protocol";
import { supabase } from "../lib/supabase";

const MONO = "'DM Mono', 'Courier New', monospace";

const GLASS = {
  bg: "rgba(30, 30, 36, 0.82)",
  bgGold: "rgba(60, 48, 28, 0.82)",
  border: "0.5px solid rgba(200, 168, 118, 0.28)",
  borderSubtle: "0.5px solid rgba(255, 255, 255, 0.08)",
  blur: "blur(24px) saturate(180%)",
  shadow: "0 4px 14px rgba(0,0,0,0.5), inset 0 0.5px 0 rgba(255,255,255,0.08)",
};

const PANEL = {
  background: GLASS.bg,
  backdropFilter: GLASS.blur,
  WebkitBackdropFilter: GLASS.blur,
  border: GLASS.border,
  borderRadius: 14,
  boxShadow: GLASS.shadow,
};

const Label = ({ children, color = "#9A9488" }) => (
  <div style={{
    fontSize: 9,
    color,
    letterSpacing: 2,
    textTransform: "uppercase",
    marginBottom: 6,
    fontWeight: 600,
  }}>{children}</div>
);

const getGreeting = () => {
  const h = new Date().getHours();
  if (h < 5) return "Good night";
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  if (h < 21) return "Good evening";
  return "Good night";
};

const formatTime = (time) => {
  if (!time) return "";
  const [h, m] = time.split(":");
  const hr = parseInt(h);
  const ampm = hr >= 12 ? "PM" : "AM";
  const h12 = hr % 12 || 12;
  return `${h12}:${m} ${ampm}`;
};

export default function HomeView({ onQuickLog, onNavigate }) {
  const [protocol, setProtocol] = useState(null);
  const [now, setNow] = useState(new Date());
  const [recentSymptoms, setRecentSymptoms] = useState([]);
  const [latestPost, setLatestPost] = useState(null);
  const [recentlyRead, setRecentlyRead] = useState([]);

  // Fetch the most recent blog post for the teaser card.
  // Reads from the localStorage cache first so it renders instantly,
  // then refreshes in the background from Supabase.
  useEffect(() => {
    let cachedPosts = [];
    try {
      const raw = localStorage.getItem("stack_tracker_blog_posts_cache_v1");
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed?.posts)) {
          cachedPosts = parsed.posts;
          if (parsed.posts[0]) setLatestPost(parsed.posts[0]);
        }
      }
    } catch { /* empty */ }

    // Reading history: last 3 read posts, cross-referenced with the cached list
    try {
      const readRaw = localStorage.getItem("stack_tracker_blog_read_v1");
      if (readRaw) {
        const readIds = new Set(JSON.parse(readRaw) || []);
        const recent = cachedPosts.filter((p) => readIds.has(p.id)).slice(0, 3);
        setRecentlyRead(recent);
      }
    } catch { /* empty */ }

    let cancelled = false;
    (async () => {
      try {
        const { data, error } = await supabase
          .from("blog_posts")
          .select("id,title,excerpt,published_at,sources")
          .order("published_at", { ascending: false })
          .limit(1);
        if (!error && !cancelled && data && data[0]) setLatestPost(data[0]);
      } catch { /* empty */ }
    })();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    // Load or seed example protocol
    let p = getProtocol();
    if (!p) {
      p = EXAMPLE_PROTOCOL;
      saveProtocol(p);
    }
    setProtocol(p);

    // Load recent symptoms for AI suggestions
    try {
      const symptoms = JSON.parse(localStorage.getItem("perf_symptoms") || "[]");
      setRecentSymptoms(symptoms.slice(0, 5));
    } catch { /* ignore */ }

    // Tick clock
    const tick = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(tick);
  }, []);

  if (!protocol) {
    return <div style={{ padding: 20, color: "#9A9488" }}>Loading...</div>;
  }

  const cycleWeek = getCycleWeek(protocol);
  const cycleDay = getCycleDay(protocol);
  const progressPct = getProgressPercent(protocol);
  const remainingDays = getRemainingDays(protocol);
  const todaysPins = getTodaysScheduledPins(protocol);
  const weekSchedule = getWeekSchedule(protocol);
  const suggestions = getAiSuggestions(protocol, recentSymptoms);

  const dateStr = now.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
  const timeStr = now.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false });

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      {/* ========== WELCOME + DATE/TIME CARD ========== */}
      <div style={{
        ...PANEL,
        padding: "20px 22px",
        background: "rgba(200, 168, 118, 0.05)",
        border: "0.5px solid rgba(200, 168, 118, 0.22)",
      }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
          <div>
            <div style={{ fontSize: 10, color: "#A89C85", letterSpacing: 2, textTransform: "uppercase", marginBottom: 4, fontWeight: 600 }}>
              {getGreeting()}
            </div>
            <div style={{ fontSize: 22, color: "#E4C89E", fontWeight: 800, letterSpacing: -0.3, textShadow: "0 0 28px rgba(200,168,118,0.55)" }}>
              Tobias
            </div>
            <div style={{ fontSize: 11, color: "#B0A896", marginTop: 8, letterSpacing: 0.5, fontWeight: 500 }}>
              {dateStr}
            </div>
          </div>
          <div style={{ textAlign: "right" }}>
            <div style={{ fontSize: 9, color: "#A89C85", letterSpacing: 2, textTransform: "uppercase", fontWeight: 600 }}>Now</div>
            <div style={{ fontSize: 32, fontWeight: 700, color: "#F0E8D4", letterSpacing: -1, lineHeight: 1 }}>
              {timeStr}
            </div>
          </div>
        </div>
      </div>

      {/* ========== CYCLE PROGRESS CARD ========== */}
      <div style={{ ...PANEL, padding: "18px 20px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 16 }}>
          <div>
            <Label>Active Protocol</Label>
            <div style={{ fontSize: 16, color: "#E8E0D0", fontWeight: 700, letterSpacing: -0.2 }}>
              {protocol.name}
            </div>
          </div>
          <div style={{
            padding: "4px 10px",
            background: "rgba(126, 200, 126, 0.08)",
            border: "0.5px solid rgba(126, 200, 126, 0.3)",
            borderRadius: 4,
            fontSize: 9, color: "#7EC87E", letterSpacing: 1.5, fontWeight: 700,
          }}>● ACTIVE</div>
        </div>

        <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8, fontSize: 11, color: "#B0A896", fontWeight: 600 }}>
          <span>Week {cycleWeek} of {protocol.durationWeeks}</span>
          <span>{remainingDays} days remaining</span>
        </div>

        <div style={{
          height: 6,
          background: "rgba(255,255,255,0.04)",
          borderRadius: 4,
          overflow: "hidden",
          border: "0.5px solid rgba(255,255,255,0.06)",
        }}>
          <div style={{
            width: `${progressPct}%`,
            height: "100%",
            background: "linear-gradient(90deg, #C8A876, #E4C89E)",
            borderRadius: 4,
            boxShadow: "0 0 12px rgba(200,168,118,0.5)",
            transition: "width 0.4s",
          }} />
        </div>

        <div style={{ marginTop: 10, fontSize: 10, color: "#9A9488", letterSpacing: 1, fontWeight: 600 }}>
          {progressPct}% COMPLETE · DAY {cycleDay}
        </div>
      </div>

      {/* ========== TODAY'S PINS CARD ========== */}
      <div style={PANEL}>
        <div style={{
          padding: "16px 20px 14px",
          borderBottom: "0.5px solid rgba(255,255,255,0.04)",
          display: "flex", justifyContent: "space-between", alignItems: "center",
        }}>
          <div>
            <Label>Today's Schedule</Label>
            <div style={{ fontSize: 14, color: "#E8E0D0", fontWeight: 700 }}>
              {todaysPins.length === 0
                ? "Rest day"
                : `${todaysPins.length} pin${todaysPins.length !== 1 ? "s" : ""} scheduled`}
            </div>
          </div>
          <div style={{
            fontSize: 32, fontWeight: 700, color: "#C8A876",
            textShadow: "0 0 20px rgba(200,168,118,0.3)",
            lineHeight: 1,
          }}>
            {todaysPins.length}
          </div>
        </div>

        {todaysPins.length === 0 ? (
          <div style={{ padding: "20px", textAlign: "center", fontSize: 11, color: "#7A7468", letterSpacing: 1, fontWeight: 600 }}>
            NO COMPOUNDS SCHEDULED TODAY
          </div>
        ) : (
          <div style={{ padding: "8px 8px 12px" }}>
            {todaysPins.map((pin) => (
              <div key={pin.id} style={{
                display: "flex", alignItems: "center", gap: 12,
                padding: "12px 14px",
                background: `linear-gradient(90deg, ${pin.color}14 0%, transparent 60%)`,
                borderLeft: `2px solid ${pin.color}`,
                borderRadius: 4,
                marginBottom: 4,
              }}>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 14, color: pin.color, fontWeight: 700, marginBottom: 3, textShadow: `0 0 16px ${pin.color}40` }}>
                    {pin.name}
                  </div>
                  <div style={{ fontSize: 11, color: "#B0A896", fontWeight: 500, lineHeight: 1.4 }}>
                    <span style={{ color: "#E0D4BC", fontWeight: 700 }}>{pin.dose}{pin.unit}</span>
                    {" · "}{formatTime(pin.time)}{pin.notes ? ` · ${pin.notes}` : ""}
                  </div>
                </div>
                <button onClick={() => onQuickLog?.(pin)} style={{
                  padding: "8px 14px",
                  background: `${pin.color}18`,
                  backdropFilter: GLASS.blur,
                  WebkitBackdropFilter: GLASS.blur,
                  border: `0.5px solid ${pin.color}60`,
                  borderRadius: 6,
                  color: pin.color,
                  fontSize: 9, letterSpacing: 1.5, fontWeight: 700,
                  cursor: "pointer", fontFamily: MONO,
                  boxShadow: `0 0 12px ${pin.color}20`,
                }}>LOG</button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ========== WEEK OVERVIEW ========== */}
      <div style={{ ...PANEL, padding: "16px 20px" }}>
        <Label>This Week</Label>
        <div style={{ display: "flex", gap: 6, marginTop: 10 }}>
          {weekSchedule.map((day, i) => (
            <div key={i} style={{
              flex: 1, textAlign: "center",
              padding: "10px 4px 8px",
              background: day.isToday ? "rgba(200,168,118,0.10)" : "rgba(255,255,255,0.02)",
              backdropFilter: GLASS.blur,
              WebkitBackdropFilter: GLASS.blur,
              border: day.isToday ? "0.5px solid rgba(200,168,118,0.45)" : "0.5px solid rgba(255,255,255,0.04)",
              borderRadius: 6,
              boxShadow: day.isToday ? "0 0 12px rgba(200,168,118,0.15)" : "none",
            }}>
              <div style={{
                fontSize: 9, color: day.isToday ? "#E4C89E" : "#9A9488",
                letterSpacing: 1.5, fontWeight: 700, marginBottom: 6,
              }}>{day.label}</div>
              <div style={{
                fontSize: 15, color: day.isToday ? "#F0E8D4" : "#B0A896",
                fontWeight: 700, marginBottom: 6,
              }}>{day.date.getDate()}</div>
              <div style={{ display: "flex", gap: 2, justifyContent: "center", flexWrap: "wrap" }}>
                {day.compounds.slice(0, 3).map((c, idx) => (
                  <div key={idx} style={{
                    width: 5, height: 5, borderRadius: "50%",
                    background: c.color,
                    boxShadow: `0 0 5px ${c.color}`,
                  }} />
                ))}
                {day.compounds.length > 3 && (
                  <div style={{ fontSize: 8, color: "#9A9488", fontWeight: 600 }}>+{day.compounds.length - 3}</div>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* ========== AI SUGGESTIONS ========== */}
      {suggestions.length > 0 && (
        <div style={PANEL}>
          <div style={{
            padding: "14px 20px 10px",
            borderBottom: "0.5px solid rgba(255,255,255,0.04)",
            display: "flex", alignItems: "center", gap: 8,
          }}>
            <div style={{
              fontSize: 9, color: "#A89BC8",
              padding: "2px 8px",
              background: "rgba(168, 155, 200, 0.1)",
              border: "0.5px solid rgba(168, 155, 200, 0.3)",
              borderRadius: 3,
              letterSpacing: 1.5, fontWeight: 700,
            }}>AI INSIGHTS</div>
            <div style={{ fontSize: 10, color: "#9A9488", letterSpacing: 1, fontWeight: 500 }}>
              Based on your research DB + recent check-ins
            </div>
          </div>
          <div style={{ padding: 8 }}>
            {suggestions.map((s, i) => (
              <div key={i} style={{
                padding: "12px 14px",
                background: `linear-gradient(90deg, ${s.color}14 0%, transparent 70%)`,
                borderLeft: `2px solid ${s.color}`,
                borderRadius: 4,
                marginBottom: 4,
              }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
                  <div style={{ fontSize: 13 }}>{s.icon}</div>
                  <div style={{ fontSize: 11, color: s.color, fontWeight: 700, letterSpacing: 0.5 }}>
                    {s.title}
                  </div>
                </div>
                <div style={{ fontSize: 11, color: "#B0A896", lineHeight: 1.5, fontWeight: 500 }}>
                  {s.message}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ========== ACTIVE STACK GRID ========== */}
      <div style={PANEL}>
        <div style={{
          padding: "14px 20px 10px",
          borderBottom: "0.5px solid rgba(255,255,255,0.04)",
        }}>
          <Label>Active Stack</Label>
          <div style={{ fontSize: 14, color: "#E8E0D0", fontWeight: 700 }}>
            {protocol.compounds.length} compound{protocol.compounds.length !== 1 ? "s" : ""}
          </div>
        </div>
        <div style={{
          padding: 8,
          display: "grid",
          gridTemplateColumns: "1fr 1fr",
          gap: 4,
        }}>
          {protocol.compounds.map((c) => {
            const freqPreset = ["daily", "eod", "2x", "3x", "weekly"].includes(c.frequency)
              ? c.frequency.toUpperCase().replace("_", " ")
              : "CUSTOM";
            return (
              <div key={c.id} style={{
                padding: "12px 14px",
                background: `${c.color}08`,
                backdropFilter: GLASS.blur,
                WebkitBackdropFilter: GLASS.blur,
                border: `0.5px solid ${c.color}28`,
                borderRadius: 8,
                boxShadow: `0 0 12px ${c.color}10`,
              }}>
                <div style={{ fontSize: 11, color: c.color, fontWeight: 700, marginBottom: 6, letterSpacing: 0.3 }}>
                  {c.name}
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
                  <div style={{ fontSize: 17, color: "#F0E8D4", fontWeight: 700 }}>
                    {c.dose}<span style={{ fontSize: 10, color: "#9A9488", marginLeft: 2, fontWeight: 600 }}>{c.unit}</span>
                  </div>
                  <div style={{ fontSize: 9, color: "#9A9488", letterSpacing: 1, fontWeight: 700 }}>{freqPreset}</div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* ========== LATEST FROM THE BLOG ========== */}
      {latestPost && (
        <button
          onClick={() => onNavigate?.("blog")}
          style={{
            ...PANEL,
            padding: "16px 18px",
            marginBottom: 14,
            textAlign: "left",
            cursor: "pointer",
            fontFamily: MONO,
            color: "#E8E0D0",
            width: "100%",
          }}
        >
          <div style={{
            fontSize: 8, color: "#B0A896", letterSpacing: 2, marginBottom: 6,
            textTransform: "uppercase",
          }}>
            LATEST FROM THE BLOG{latestPost.sources?.length ? ` · ${latestPost.sources.length} SOURCES` : ""}
          </div>
          <div style={{
            fontSize: 14, color: "#C8A876", fontWeight: 700,
            lineHeight: 1.3, marginBottom: 6,
          }}>
            {latestPost.title}
          </div>
          {latestPost.excerpt && (
            <div style={{
              fontSize: 11, color: "#C0B8A8", lineHeight: 1.5,
              display: "-webkit-box",
              WebkitLineClamp: 2,
              WebkitBoxOrient: "vertical",
              overflow: "hidden",
            }}>
              {latestPost.excerpt}
            </div>
          )}
          <div style={{
            fontSize: 8, color: "#C8A876", letterSpacing: 2, marginTop: 8,
          }}>
            READ IN BLOG →
          </div>
        </button>
      )}

      {/* ========== RECENTLY READ ========== */}
      {recentlyRead.length > 0 && (
        <div style={{
          marginBottom: 14,
          fontFamily: MONO,
        }}>
          <Label>Recently Read</Label>
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            {recentlyRead.map((p) => (
              <button
                key={p.id}
                onClick={() => onNavigate?.("blog")}
                style={{
                  ...PANEL,
                  borderRadius: 8,
                  padding: "10px 14px",
                  textAlign: "left",
                  cursor: "pointer",
                  color: "#E8E0D0",
                  fontFamily: MONO,
                  width: "100%",
                  opacity: 0.85,
                }}
              >
                <div style={{
                  fontSize: 8, color: "#B0A896", letterSpacing: 1.5,
                  textTransform: "uppercase", marginBottom: 3,
                }}>
                  {new Date(p.published_at).toLocaleDateString("en-GB", { day: "numeric", month: "short" }).toUpperCase()}
                </div>
                <div style={{
                  fontSize: 11, color: "#C8A876", fontWeight: 600,
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                }}>
                  {p.title}
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* ========== EDIT STACK BUTTON ========== */}
      <button onClick={() => onNavigate?.("stack")} style={{
        padding: "14px",
        background: "rgba(255,255,255,0.02)",
        backdropFilter: GLASS.blur,
        WebkitBackdropFilter: GLASS.blur,
        border: "0.5px solid rgba(200, 168, 118, 0.25)",
        borderRadius: 10,
        color: "#C8A876",
        fontSize: 10, letterSpacing: 2, fontWeight: 700,
        cursor: "pointer", fontFamily: MONO,
        width: "100%",
      }}>
        EDIT STACK →
      </button>
    </div>
  );
}
