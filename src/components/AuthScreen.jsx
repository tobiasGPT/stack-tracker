import { useState } from "react";
import { signUp, signIn } from "../lib/vault";

const MONO = "'DM Mono', 'Courier New', monospace";

const GLASS = {
  bg: "rgba(30, 30, 36, 0.82)",
  border: "0.5px solid rgba(200, 168, 118, 0.28)",
  blur: "blur(24px) saturate(180%)",
  blurHeavy: "blur(40px) saturate(200%)",
  shadow: "0 4px 14px rgba(0,0,0,0.5), inset 0 0.5px 0 rgba(255,255,255,0.08)",
};

const INPUT = {
  background: "rgba(255,255,255,0.04)",
  backdropFilter: GLASS.blur,
  WebkitBackdropFilter: GLASS.blur,
  border: "0.5px solid rgba(200,168,118,0.2)",
  borderRadius: 6,
  padding: "13px 14px",
  color: "#E8E0D0",
  fontSize: 14,
  fontFamily: MONO,
  outline: "none",
  width: "100%",
  boxSizing: "border-box",
  letterSpacing: 0.5,
};

const GOLD_BTN = {
  padding: "14px 16px",
  background: "linear-gradient(135deg, #C8A876 0%, #A8884E 100%)",
  border: "none",
  borderRadius: 6,
  color: "#0A0A0A",
  fontSize: 11,
  fontWeight: 700,
  cursor: "pointer",
  fontFamily: MONO,
  letterSpacing: 2,
  width: "100%",
  boxShadow: "0 4px 16px rgba(200,168,118,0.3), inset 0 1px 0 rgba(255,255,255,0.2)",
  transition: "transform 0.15s",
};

export default function AuthScreen({ onSuccess }) {
  const [mode, setMode] = useState("signin"); // "signin" | "signup"
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setInfo("");
    setLoading(true);
    try {
      if (mode === "signup") {
        if (password.length < 8) {
          throw new Error("Password must be at least 8 characters.");
        }
        if (password !== confirmPassword) {
          throw new Error("Passwords don't match.");
        }
        const result = await signUp(email, password);
        if (result.session) {
          // Email confirmation disabled — vault is ready, proceed straight in
          onSuccess?.();
        } else {
          // Email confirmation required — wait for user to click link, then sign in
          setInfo("Check your email and click the confirmation link. Then come back and sign in with the same password.");
          setMode("signin");
          setPassword("");
          setConfirmPassword("");
        }
      } else {
        await signIn(email, password);
        onSuccess?.();
      }
    } catch (err) {
      setError(err.message || "Something went wrong.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{
      minHeight: "100vh",
      background: "#0A0A0A",
      color: "#E8E0D0",
      fontFamily: MONO,
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      padding: 20,
      position: "relative",
      isolation: "isolate",
    }}>
      {/* Background gradient mesh */}
      <div style={{
        position: "fixed", inset: 0, zIndex: -1, pointerEvents: "none",
        background: `
          radial-gradient(ellipse at 20% 10%, rgba(138, 43, 226, 0.10) 0%, transparent 55%),
          radial-gradient(ellipse at 80% 20%, rgba(200, 168, 118, 0.08) 0%, transparent 50%),
          radial-gradient(ellipse at 50% 90%, rgba(59, 130, 246, 0.06) 0%, transparent 60%),
          #0A0A0A
        `,
      }} />

      {/* Card */}
      <div style={{
        width: "100%",
        maxWidth: 380,
        background: GLASS.bg,
        backdropFilter: GLASS.blurHeavy,
        WebkitBackdropFilter: GLASS.blurHeavy,
        border: GLASS.border,
        borderRadius: 16,
        padding: "36px 28px",
        boxShadow: GLASS.shadow,
      }}>
        {/* Brand header */}
        <div style={{ textAlign: "center", marginBottom: 32 }}>
          <div style={{
            fontSize: 10, color: "#9A9488", letterSpacing: 4,
            textTransform: "uppercase", marginBottom: 6,
          }}>Performance OS</div>
          <div style={{
            fontSize: 22, fontWeight: 700, color: "#C8A876",
            letterSpacing: -0.5,
            textShadow: "0 0 30px rgba(200,168,118,0.4)",
          }}>STACK TRACKER</div>
          <div style={{
            fontSize: 9, color: "#7A7468", letterSpacing: 2,
            marginTop: 8, textTransform: "uppercase",
          }}>
            {mode === "signin" ? "Unlock your vault" : "Create your vault"}
          </div>
        </div>

        {/* Mode toggle */}
        <div style={{
          display: "flex", gap: 4, marginBottom: 24,
          background: "rgba(255,255,255,0.02)",
          border: "0.5px solid rgba(255,255,255,0.05)",
          borderRadius: 6, padding: 4,
        }}>
          {["signin", "signup"].map(m => (
            <button
              key={m}
              type="button"
              onClick={() => { setMode(m); setError(""); setInfo(""); }}
              style={{
                flex: 1, padding: "9px 0",
                background: mode === m ? "rgba(200,168,118,0.12)" : "transparent",
                border: mode === m ? "0.5px solid rgba(200,168,118,0.35)" : "0.5px solid transparent",
                borderRadius: 4,
                color: mode === m ? "#C8A876" : "#555",
                fontSize: 10, letterSpacing: 2, cursor: "pointer",
                fontFamily: MONO, fontWeight: 700,
                transition: "all 0.2s",
              }}
            >
              {m === "signin" ? "SIGN IN" : "SIGN UP"}
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmit}>
          <div style={{ marginBottom: 14 }}>
            <div style={{
              fontSize: 9, color: "#9A9488", letterSpacing: 2,
              marginBottom: 6, textTransform: "uppercase",
            }}>Email</div>
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              placeholder="you@domain.com"
              style={INPUT}
            />
          </div>

          <div style={{ marginBottom: mode === "signup" ? 14 : 20 }}>
            <div style={{
              fontSize: 9, color: "#9A9488", letterSpacing: 2,
              marginBottom: 6, textTransform: "uppercase",
            }}>Vault Password</div>
            <input
              type="password"
              required
              autoComplete={mode === "signin" ? "current-password" : "new-password"}
              value={password}
              onChange={e => setPassword(e.target.value)}
              placeholder="••••••••"
              style={INPUT}
            />
          </div>

          {mode === "signup" && (
            <div style={{ marginBottom: 20 }}>
              <div style={{
                fontSize: 9, color: "#9A9488", letterSpacing: 2,
                marginBottom: 6, textTransform: "uppercase",
              }}>Confirm Password</div>
              <input
                type="password"
                required
                autoComplete="new-password"
                value={confirmPassword}
                onChange={e => setConfirmPassword(e.target.value)}
                placeholder="••••••••"
                style={INPUT}
              />
            </div>
          )}

          {error && (
            <div style={{
              padding: "10px 12px",
              background: "rgba(200, 126, 126, 0.08)",
              border: "0.5px solid rgba(200, 126, 126, 0.4)",
              borderRadius: 6,
              color: "#C87E7E",
              fontSize: 10, letterSpacing: 0.5,
              marginBottom: 16,
            }}>{error}</div>
          )}

          {info && (
            <div style={{
              padding: "10px 12px",
              background: "rgba(126, 200, 126, 0.08)",
              border: "0.5px solid rgba(126, 200, 126, 0.4)",
              borderRadius: 6,
              color: "#7EC87E",
              fontSize: 10, letterSpacing: 0.5,
              marginBottom: 16,
            }}>{info}</div>
          )}

          <button
            type="submit"
            disabled={loading}
            style={{
              ...GOLD_BTN,
              opacity: loading ? 0.6 : 1,
              cursor: loading ? "wait" : "pointer",
            }}
          >
            {loading
              ? "WORKING..."
              : mode === "signin" ? "UNLOCK VAULT" : "CREATE VAULT"}
          </button>

          {mode === "signup" && (
            <div style={{
              marginTop: 18,
              padding: "10px 12px",
              background: "rgba(255, 215, 0, 0.04)",
              border: "0.5px solid rgba(255, 215, 0, 0.2)",
              borderRadius: 6,
              fontSize: 9, color: "#B0A896",
              lineHeight: 1.6, letterSpacing: 0.3,
            }}>
              ⚠ Your vault password encrypts your data locally. Supabase never sees it.
              <strong style={{ color: "#C8A876" }}> If you forget it, your data cannot be recovered.</strong> Save it to your password manager.
            </div>
          )}
        </form>
      </div>
    </div>
  );
}
