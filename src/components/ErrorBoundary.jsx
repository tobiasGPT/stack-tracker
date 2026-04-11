import { Component } from "react";

const MONO = "'DM Mono', 'Courier New', monospace";
const GOLD = "#C8A876";
const GOLD_DIM = "#B0A896";

/**
 * Minimal error boundary. Catches render errors in its subtree and shows a
 * parchment/gold styled fallback with a "RELOAD" button. Logs to console
 * so failures are still visible during development.
 */
export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    // eslint-disable-next-line no-console
    console.error("[ErrorBoundary]", error, info?.componentStack);
  }

  reset = () => this.setState({ error: null });

  render() {
    if (!this.state.error) return this.props.children;

    return (
      <div style={{
        padding: 32,
        fontFamily: MONO,
        color: "#E8E0D0",
        textAlign: "center",
      }}>
        <div style={{
          fontSize: 10, letterSpacing: 3, color: "#C87E7E",
          textTransform: "uppercase", marginBottom: 18,
        }}>
          SOMETHING BROKE HERE
        </div>
        <div style={{
          fontSize: 11, color: GOLD_DIM, maxWidth: 440, margin: "0 auto",
          marginBottom: 24, lineHeight: 1.6,
        }}>
          {String(this.state.error?.message || this.state.error || "unknown error")}
        </div>
        <button
          onClick={this.reset}
          style={{
            padding: "10px 18px",
            background: "rgba(200,168,118,0.08)",
            border: `0.5px solid ${GOLD}`,
            color: GOLD,
            fontSize: 10, letterSpacing: 2,
            borderRadius: 4,
            fontFamily: MONO,
            cursor: "pointer",
            textTransform: "uppercase",
          }}
        >
          ↻ TRY AGAIN
        </button>
      </div>
    );
  }
}
