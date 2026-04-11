import { useState, useEffect } from "react";
import { PEPTIDES, CATEGORIES, TIERS, filterPeptides } from "./peptideData";
import AuthScreen from "./components/AuthScreen";
import HomeView from "./components/HomeView";
import StackBuilder from "./components/StackBuilder";
import BlogView from "./components/BlogView";
import ErrorBoundary from "./components/ErrorBoundary";
import { supabase } from "./lib/supabase";
import * as vault from "./lib/vault";

// Temporary: bypass auth until Supabase is properly configured.
// Set to false to re-enable encrypted vault.
const BYPASS_AUTH = true;

const COMPOUNDS = [
  { id: "test", name: "Testosterone E/C", unit: "mg", color: "#C8A876" },
  { id: "bpc157", name: "BPC-157", unit: "mcg", color: "#7EB8A4" },
  { id: "tb500", name: "TB-500", unit: "mg", color: "#8BA7C7" },
  { id: "ta1", name: "Thymosin Alpha-1", unit: "mg", color: "#B8907E" },
  { id: "adamax", name: "Adamax", unit: "mcg", color: "#A89BC8" },
  { id: "selank", name: "Selank", unit: "mcg", color: "#7EC8B8" },
  { id: "epithalon", name: "Epithalon", unit: "mg", color: "#C8B87E" },
  { id: "tadalafil", name: "Tadalafil", unit: "mg", color: "#C87E8B" },
  { id: "arimidex", name: "Arimidex", unit: "mg", color: "#8BC87E" },
  { id: "vyvanse", name: "Vyvanse", unit: "mg", color: "#C87EB8" },
];

const INJECTION_SITES = ["Glute L", "Glute R", "Quad L", "Quad R", "Delt L", "Delt R", "Abdomen"];

const SYMPTOMS = [
  { id: "energy", label: "Energy", icon: "⚡" },
  { id: "mood", label: "Mood", icon: "🧠" },
  { id: "libido", label: "Libido", icon: "🔥" },
  { id: "sleep", label: "Sleep", icon: "🌙" },
  { id: "recovery", label: "Recovery", icon: "💪" },
  { id: "bloat", label: "Bloat", icon: "💧" },
  { id: "acne", label: "Acne", icon: "⚠️" },
  { id: "bp", label: "BP Feel", icon: "❤️" },
];

const MONO = "'DM Mono', 'Courier New', monospace";
const formatDate = (d) => new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
const todayStr = () => new Date().toISOString().split("T")[0];

// Glass design tokens
// Card bg is LIGHTER than page bg so cards pop cleanly, with tighter shadow to prevent bleed
const GLASS = {
  bg: "rgba(30, 30, 36, 0.82)",
  bgGold: "rgba(60, 48, 28, 0.82)",
  border: "0.5px solid rgba(200, 168, 118, 0.28)",
  borderSubtle: "0.5px solid rgba(255, 255, 255, 0.08)",
  blur: "blur(24px) saturate(180%)",
  blurHeavy: "blur(40px) saturate(200%)",
  shadow: "0 4px 14px rgba(0,0,0,0.5), inset 0 0.5px 0 rgba(255,255,255,0.08)",
  shadowGold: "0 4px 14px rgba(0,0,0,0.5), inset 0 0.5px 0 rgba(200,168,118,0.12)",
};

const INPUT = {
  background: "rgba(255,255,255,0.04)",
  backdropFilter: GLASS.blur,
  WebkitBackdropFilter: GLASS.blur,
  border: "0.5px solid rgba(200,168,118,0.18)",
  borderRadius: 6,
  padding: "11px 14px",
  color: "#E8E0D0",
  fontSize: 15,
  fontFamily: MONO,
  outline: "none",
  width: "100%",
  boxSizing: "border-box",
  transition: "border-color 0.2s",
};

const GOLD_BTN = {
  padding: "11px 16px",
  background: "linear-gradient(135deg, #C8A876 0%, #A8884E 100%)",
  border: "none",
  borderRadius: 6,
  color: "#0A0A0A",
  fontSize: 11,
  fontWeight: 700,
  cursor: "pointer",
  fontFamily: MONO,
  whiteSpace: "nowrap",
  letterSpacing: 1,
  boxShadow: "0 4px 16px rgba(200,168,118,0.3), inset 0 1px 0 rgba(255,255,255,0.2)",
};

const GLASS_PANEL = {
  background: GLASS.bg,
  backdropFilter: GLASS.blur,
  WebkitBackdropFilter: GLASS.blur,
  border: GLASS.border,
  borderRadius: 8,
  boxShadow: GLASS.shadow,
};

const GLASS_PANEL_GOLD = {
  background: GLASS.bgGold,
  backdropFilter: GLASS.blur,
  WebkitBackdropFilter: GLASS.blur,
  border: GLASS.border,
  borderRadius: 8,
  boxShadow: GLASS.shadowGold,
};

function Lbl({ children }) {
  return <div style={{ fontSize: 10, color: "#B0A896", letterSpacing: 2, marginBottom: 8, textTransform: "uppercase" }}>{children}</div>;
}

function ResBox({ label, value, unit }) {
  return (
    <div style={{ ...GLASS_PANEL_GOLD, padding: "14px 16px", marginTop: 12, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
      <div style={{ fontSize: 10, color: "#B0A896", letterSpacing: 2 }}>{label}</div>
      <div style={{ fontSize: 20, color: "#C8A876", fontWeight: 700 }}>
        {value}<span style={{ fontSize: 12, color: "#B0A896", marginLeft: 4 }}>{unit}</span>
      </div>
    </div>
  );
}

// 3ml IM syringe visual — wider barrel, ml markings, thicker needle
// Used for intramuscular testosterone injections
function IMSyringe({ doseMl = 0, maxMl = 3, color = "#C8A876" }) {
  const safeDose = Math.max(0, Math.min(maxMl, doseMl));
  const fillPct = (safeDose / maxMl) * 100;
  const majorMarks = [0, 0.5, 1.0, 1.5, 2.0, 2.5, 3.0];
  const minorMarks = [];
  for (let i = 1; i <= 30; i++) {
    if (i % 5 !== 0) minorMarks.push(i / 10);
  }

  return (
    <div style={{ marginTop: 16 }}>
      <div style={{ fontSize: 8, color: "#9A9488", letterSpacing: 2, marginBottom: 8, textTransform: "uppercase" }}>
        3ml IM Syringe · 23g–25g · 1"–1.5" Needle
      </div>
      <svg viewBox="0 0 380 90" style={{ width: "100%", display: "block" }}>
        <defs>
          <linearGradient id="imSyringeGold" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor={color} stopOpacity="0.22" />
            <stop offset="100%" stopColor={color} stopOpacity="0.5" />
          </linearGradient>
        </defs>

        {/* Plunger (larger for IM) */}
        <rect x="2" y="22" width="20" height="42" fill="#444" rx="2" />
        <rect x="16" y="26" width="10" height="34" fill="#666" rx="1" />
        <line x1="26" y1="43" x2="28" y2="43" stroke="#777" strokeWidth="2" />

        {/* Barrel (wider 3ml) */}
        <rect x="28" y="18" width="260" height="50" fill="rgba(255,255,255,0.02)" stroke="#555" strokeWidth="1" rx="2" />

        {/* Filled portion */}
        {fillPct > 0 && (
          <rect x="28" y="18" width={260 * (fillPct / 100)} height="50" fill="url(#imSyringeGold)" />
        )}

        {/* Fill edge glow */}
        {fillPct > 0 && (
          <line
            x1={28 + 260 * (fillPct / 100)}
            y1="14"
            x2={28 + 260 * (fillPct / 100)}
            y2="72"
            stroke={color}
            strokeWidth="1.8"
            style={{ filter: `drop-shadow(0 0 6px ${color})` }}
          />
        )}

        {/* Minor marks (every 0.1 ml) */}
        {minorMarks.map((ml) => {
          const x = 28 + 260 * (ml / maxMl);
          return (
            <line
              key={`m${ml}`}
              x1={x} y1="18" x2={x} y2="24"
              stroke="#333" strokeWidth="0.5"
            />
          );
        })}

        {/* Major ml marks */}
        {majorMarks.map((ml) => {
          const x = 28 + 260 * (ml / maxMl);
          const isActive = Math.abs(safeDose - ml) < 0.05;
          return (
            <g key={ml}>
              <line
                x1={x} y1="14" x2={x} y2="18"
                stroke={isActive ? color : "#777"}
                strokeWidth={isActive ? 2 : 1}
              />
              <line
                x1={x} y1="68" x2={x} y2="72"
                stroke={isActive ? color : "#777"}
                strokeWidth={isActive ? 2 : 1}
              />
              <text
                x={x} y="84"
                fill={isActive ? color : "#B0A896"}
                fontSize="8"
                fontFamily="'DM Mono', monospace"
                textAnchor="middle"
                fontWeight={isActive ? 700 : 600}
              >{ml.toFixed(1)}</text>
            </g>
          );
        })}

        {/* ml unit label */}
        <text x="156" y="46" fill="#9A9488" fontSize="7" fontFamily="'DM Mono', monospace" textAnchor="middle" fontWeight="600">
          ml
        </text>

        {/* Needle hub */}
        <rect x="288" y="36" width="10" height="14" fill="#666" rx="1" />
        <rect x="293" y="40" width="3" height="6" fill="#888" />

        {/* Needle shaft — thicker + longer for IM */}
        <line x1="298" y1="43" x2="372" y2="43" stroke="#aaa" strokeWidth="3.5" />
        {/* Needle bevel tip */}
        <line x1="368" y1="43" x2="372" y2="40" stroke="#aaa" strokeWidth="2" />

        {/* Dose label above fill edge */}
        {safeDose > 0 && (
          <text
            x={28 + 260 * (fillPct / 100)}
            y="10"
            fill={color}
            fontSize="10"
            fontFamily="'DM Mono', monospace"
            fontWeight="700"
            textAnchor="middle"
            style={{ filter: `drop-shadow(0 0 6px ${color})` }}
          >{safeDose.toFixed(2)} ml</text>
        )}
      </svg>
    </div>
  );
}

// U-100 insulin syringe visual — horizontal barrel with IU markings
function InsulinSyringe({ doseIu = 0, maxIu = 100, color = "#C8A876" }) {
  const safeDose = Math.max(0, Math.min(maxIu, doseIu));
  const fillPct = (safeDose / maxIu) * 100;
  const majorMarks = [0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100];

  return (
    <div style={{ marginTop: 16 }}>
      <div style={{ fontSize: 8, color: "#9A9488", letterSpacing: 2, marginBottom: 8, textTransform: "uppercase" }}>
        U-100 Insulin Syringe (1ml = 100 IU)
      </div>
      <svg viewBox="0 0 340 70" style={{ width: "100%", display: "block" }}>
        <defs>
          <linearGradient id="syringeGold" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor={color} stopOpacity="0.25" />
            <stop offset="100%" stopColor={color} stopOpacity="0.5" />
          </linearGradient>
        </defs>
        {/* Plunger */}
        <rect x="2" y="22" width="14" height="26" fill="#444" rx="2" />
        <rect x="10" y="26" width="8" height="18" fill="#666" rx="1" />
        {/* Barrel outline */}
        <rect x="18" y="20" width="280" height="30" fill="rgba(255,255,255,0.02)" stroke="#444" strokeWidth="1" rx="2" />
        {/* Filled portion */}
        {fillPct > 0 && (
          <rect x="18" y="20" width={280 * (fillPct / 100)} height="30" fill="url(#syringeGold)" />
        )}
        {/* Fill edge glow line */}
        {fillPct > 0 && (
          <line
            x1={18 + 280 * (fillPct / 100)}
            y1="18"
            x2={18 + 280 * (fillPct / 100)}
            y2="52"
            stroke={color}
            strokeWidth="1.5"
            style={{ filter: `drop-shadow(0 0 4px ${color})` }}
          />
        )}
        {/* Major IU marks */}
        {majorMarks.map((iu) => {
          const x = 18 + 280 * (iu / 100);
          const isActive = iu === Math.round(safeDose / 10) * 10;
          return (
            <g key={iu}>
              <line
                x1={x} y1="15" x2={x} y2="20"
                stroke={isActive ? color : "#666"}
                strokeWidth={isActive ? 1.5 : 0.8}
              />
              <line
                x1={x} y1="50" x2={x} y2="55"
                stroke={isActive ? color : "#666"}
                strokeWidth={isActive ? 1.5 : 0.8}
              />
              <text
                x={x} y="65"
                fill={isActive ? color : "#B0A896"}
                fontSize="7"
                fontFamily="'DM Mono', monospace"
                textAnchor="middle"
                fontWeight={isActive ? 700 : 600}
              >{iu}</text>
            </g>
          );
        })}
        {/* Minor (every 2 IU) marks between majors */}
        {Array.from({ length: 50 }, (_, i) => {
          const iu = (i + 1) * 2;
          if (iu % 10 === 0) return null;
          const x = 18 + 280 * (iu / 100);
          return (
            <line
              key={`m${iu}`}
              x1={x} y1="20" x2={x} y2="24"
              stroke="#333" strokeWidth="0.5"
            />
          );
        })}
        {/* Needle */}
        <rect x="298" y="33" width="4" height="4" fill="#666" />
        <line x1="302" y1="35" x2="335" y2="35" stroke="#888" strokeWidth="1.5" />
        {/* Dose label above fill edge */}
        {safeDose > 0 && (
          <text
            x={18 + 280 * (fillPct / 100)}
            y="12"
            fill={color}
            fontSize="9"
            fontFamily="'DM Mono', monospace"
            fontWeight="700"
            textAnchor="middle"
            style={{ filter: `drop-shadow(0 0 6px ${color})` }}
          >{safeDose.toFixed(0)} IU</text>
        )}
      </svg>
    </div>
  );
}

function CalcView() {
  const [mode, setMode] = useState("peptide");

  // Peptide reconstitution state
  const [vialMg, setVialMg] = useState("5");
  const [bacMl, setBacMl] = useState("2");
  const [pepDose, setPepDose] = useState("500");
  const [pepDoseUnit, setPepDoseUnit] = useState("mcg");

  // Testosterone state
  const [testConc, setTestConc] = useState("250");
  const [testDose, setTestDose] = useState("200");

  // === Peptide calculations ===
  const vialMgNum = parseFloat(vialMg) || 0;
  const bacMlNum = parseFloat(bacMl) || 0;
  const pepDoseNum = parseFloat(pepDose) || 0;

  const concMgPerMl = bacMlNum > 0 ? vialMgNum / bacMlNum : 0;
  const concMcgPerMl = concMgPerMl * 1000;
  const pepDoseMcg = pepDoseUnit === "mg" ? pepDoseNum * 1000 : pepDoseNum;
  const pepDoseMl = concMcgPerMl > 0 ? pepDoseMcg / concMcgPerMl : 0;
  const pepDoseIu = pepDoseMl * 100; // 1 ml = 100 IU
  const pepDosesPerVial = pepDoseMcg > 0 ? Math.floor((vialMgNum * 1000) / pepDoseMcg) : 0;

  // === Testosterone calculations ===
  const testConcNum = parseFloat(testConc) || 0;
  const testDoseNum = parseFloat(testDose) || 0;
  const testMl = testConcNum > 0 ? testDoseNum / testConcNum : 0;
  const testIu = testMl * 100;

  // === Helpers ===
  const modeBtn = (id, active) => ({
    flex: 1, padding: "14px 0",
    background: active ? "rgba(200,168,118,0.12)" : "rgba(255,255,255,0.02)",
    backdropFilter: GLASS.blur,
    WebkitBackdropFilter: GLASS.blur,
    border: active ? "0.5px solid rgba(200,168,118,0.5)" : GLASS.borderSubtle,
    borderRadius: 8,
    color: active ? "#C8A876" : "#555",
    fontSize: 11, letterSpacing: 2, fontWeight: 700, cursor: "pointer",
    fontFamily: MONO, transition: "all 0.2s",
    boxShadow: active ? "0 0 16px rgba(200,168,118,0.15)" : "none",
  });

  const presetBtn = (active, color = "#C8A876") => ({
    flex: 1, padding: "10px 0",
    background: active ? `${color}18` : "rgba(255,255,255,0.02)",
    backdropFilter: GLASS.blur,
    WebkitBackdropFilter: GLASS.blur,
    border: active ? `0.5px solid ${color}80` : GLASS.borderSubtle,
    borderRadius: 6,
    color: active ? color : "#555",
    fontSize: 11, fontWeight: 700, cursor: "pointer", fontFamily: MONO,
    transition: "all 0.2s",
  });

  const StepHeader = ({ num, label }) => (
    <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10, marginTop: 18 }}>
      <div style={{
        width: 20, height: 20,
        borderRadius: "50%",
        background: "rgba(200,168,118,0.12)",
        border: "0.5px solid rgba(200,168,118,0.45)",
        color: "#C8A876",
        fontSize: 10, fontWeight: 700,
        display: "flex", alignItems: "center", justifyContent: "center",
      }}>{num}</div>
      <div style={{ fontSize: 9, color: "#B0A896", letterSpacing: 2, textTransform: "uppercase" }}>
        {label}
      </div>
    </div>
  );

  return (
    <div>
      {/* Main mode toggle — Peptide vs Testosterone */}
      <div style={{ display: "flex", gap: 8, marginBottom: 20 }}>
        <button onClick={() => setMode("peptide")} style={modeBtn("peptide", mode === "peptide")}>
          PEPTIDE
        </button>
        <button onClick={() => setMode("test")} style={modeBtn("test", mode === "test")}>
          TESTOSTERONE
        </button>
      </div>

      {/* ===== PEPTIDE MODE ===== */}
      {mode === "peptide" && (
        <div>
          {/* Step 1: Vial size */}
          <StepHeader num="1" label="Vial Size (Dry Powder)" />
          <div style={{ display: "flex", gap: 6, marginBottom: 6, flexWrap: "wrap" }}>
            {["2", "5", "10", "15"].map(mg => (
              <button key={mg} onClick={() => setVialMg(mg)} style={presetBtn(vialMg === mg)}>
                {mg}mg
              </button>
            ))}
          </div>
          <div style={{ display: "flex", gap: 6, marginBottom: 8, flexWrap: "wrap" }}>
            {["20", "30", "50", "100"].map(mg => (
              <button key={mg} onClick={() => setVialMg(mg)} style={presetBtn(vialMg === mg)}>
                {mg}mg
              </button>
            ))}
          </div>
          <input
            type="number"
            value={vialMg}
            onChange={e => setVialMg(e.target.value)}
            placeholder="Custom mg"
            style={INPUT}
          />

          {/* Step 2: Bac Water */}
          <StepHeader num="2" label="Bacteriostatic Water Added" />
          <div style={{ display: "flex", gap: 6, marginBottom: 8, flexWrap: "wrap" }}>
            {["1", "2", "3", "5", "10"].map(ml => (
              <button key={ml} onClick={() => setBacMl(ml)} style={presetBtn(bacMl === ml, "#7EB8A4")}>
                {ml}ml
              </button>
            ))}
          </div>
          <input
            type="number"
            value={bacMl}
            onChange={e => setBacMl(e.target.value)}
            placeholder="Custom ml"
            style={INPUT}
          />

          {/* Concentration info */}
          {concMgPerMl > 0 && (
            <div style={{
              marginTop: 14, padding: "10px 14px",
              background: "rgba(126, 184, 164, 0.06)",
              backdropFilter: GLASS.blur,
              WebkitBackdropFilter: GLASS.blur,
              border: "0.5px solid rgba(126, 184, 164, 0.25)",
              borderRadius: 6,
            }}>
              <div style={{ fontSize: 9, color: "#9A9488", letterSpacing: 2, marginBottom: 4 }}>CONCENTRATION</div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
                <div style={{ fontSize: 16, color: "#7EB8A4", fontWeight: 700 }}>
                  {concMgPerMl.toFixed(2)}<span style={{ fontSize: 11, color: "#B0A896", marginLeft: 3 }}>mg/ml</span>
                </div>
                <div style={{ fontSize: 11, color: "#7EB8A4" }}>
                  {(concMcgPerMl / 100).toFixed(0)} mcg per IU
                </div>
              </div>
            </div>
          )}

          {/* Step 3: Dose */}
          <StepHeader num="3" label="Desired Dose" />
          <div style={{ display: "flex", gap: 8, marginBottom: 8 }}>
            <input
              type="number"
              value={pepDose}
              onChange={e => setPepDose(e.target.value)}
              placeholder="500"
              style={{ ...INPUT, flex: 1 }}
            />
            <div style={{ display: "flex", gap: 2 }}>
              {["mcg", "mg"].map(u => (
                <button
                  key={u}
                  onClick={() => setPepDoseUnit(u)}
                  style={{
                    padding: "11px 16px",
                    background: pepDoseUnit === u ? "rgba(200,168,118,0.12)" : "rgba(255,255,255,0.02)",
                    backdropFilter: GLASS.blur,
                    WebkitBackdropFilter: GLASS.blur,
                    border: pepDoseUnit === u ? "0.5px solid rgba(200,168,118,0.5)" : GLASS.borderSubtle,
                    borderRadius: 6,
                    color: pepDoseUnit === u ? "#C8A876" : "#555",
                    fontSize: 11, fontWeight: 700, cursor: "pointer", fontFamily: MONO,
                  }}
                >{u.toUpperCase()}</button>
              ))}
            </div>
          </div>

          {/* Result box */}
          {pepDoseMl > 0 && concMgPerMl > 0 && (
            <div style={{
              marginTop: 22, padding: "20px 22px",
              background: "rgba(200,168,118,0.08)",
              backdropFilter: GLASS.blur,
              WebkitBackdropFilter: GLASS.blur,
              border: "0.5px solid rgba(200,168,118,0.45)",
              borderRadius: 12,
              boxShadow: "0 0 24px rgba(200,168,118,0.12)",
            }}>
              <div style={{ fontSize: 9, color: "#B0A896", letterSpacing: 2, marginBottom: 4 }}>DRAW TO</div>
              <div style={{
                fontSize: 42, color: "#C8A876", fontWeight: 700, lineHeight: 1,
                textShadow: "0 0 20px rgba(200,168,118,0.4)",
              }}>
                {pepDoseIu.toFixed(0)}<span style={{ fontSize: 16, color: "#B0A896", marginLeft: 6 }}>IU</span>
              </div>
              <div style={{ fontSize: 11, color: "#B0A896", marginTop: 6 }}>
                = {pepDoseMl.toFixed(3)} ml · {pepDosesPerVial} doses per vial
              </div>

              {/* Syringe visual */}
              <InsulinSyringe doseIu={pepDoseIu} color="#C8A876" />

              {/* Safety notes */}
              <div style={{
                marginTop: 18, padding: "10px 12px",
                background: "rgba(255,255,255,0.02)",
                border: "0.5px solid rgba(255,255,255,0.06)",
                borderRadius: 6,
                fontSize: 9, color: "#B0A896", lineHeight: 1.6, letterSpacing: 0.3,
              }}>
                <div style={{ color: "#7EB8A4", marginBottom: 4 }}>ℹ INJECTION NOTES</div>
                • U-100 insulin syringe, 29g–31g needle<br />
                • Subcutaneous (SubQ) injection — abdomen or thigh<br />
                • Rotate sites to prevent tissue buildup<br />
                • Store reconstituted vial refrigerated, use within 28 days
              </div>
            </div>
          )}
        </div>
      )}

      {/* ===== TESTOSTERONE MODE ===== */}
      {mode === "test" && (
        <div>
          {/* Step 1: Concentration */}
          <StepHeader num="1" label="Oil Concentration" />
          <div style={{ display: "flex", gap: 6, marginBottom: 8 }}>
            {["100", "200", "250", "300"].map(c => (
              <button key={c} onClick={() => setTestConc(c)} style={presetBtn(testConc === c)}>
                {c}mg/ml
              </button>
            ))}
          </div>
          <input
            type="number"
            value={testConc}
            onChange={e => setTestConc(e.target.value)}
            placeholder="Custom mg/ml"
            style={INPUT}
          />

          {/* Step 2: Dose */}
          <StepHeader num="2" label="Desired Dose (mg)" />
          <div style={{ display: "flex", gap: 6, marginBottom: 8 }}>
            {["100", "150", "200", "250"].map(d => (
              <button key={d} onClick={() => setTestDose(d)} style={presetBtn(testDose === d)}>
                {d}mg
              </button>
            ))}
          </div>
          <input
            type="number"
            value={testDose}
            onChange={e => setTestDose(e.target.value)}
            placeholder="Custom mg"
            style={INPUT}
          />

          {/* Result box */}
          {testMl > 0 && (
            <div style={{
              marginTop: 22, padding: "20px 22px",
              background: "rgba(200,168,118,0.08)",
              backdropFilter: GLASS.blur,
              WebkitBackdropFilter: GLASS.blur,
              border: "0.5px solid rgba(200,168,118,0.45)",
              borderRadius: 12,
              boxShadow: "0 0 24px rgba(200,168,118,0.12)",
            }}>
              <div style={{ fontSize: 9, color: "#B0A896", letterSpacing: 2, marginBottom: 4 }}>DRAW TO</div>
              <div style={{
                fontSize: 42, color: "#C8A876", fontWeight: 700, lineHeight: 1,
                textShadow: "0 0 20px rgba(200,168,118,0.4)",
              }}>
                {testMl.toFixed(3)}<span style={{ fontSize: 16, color: "#B0A896", marginLeft: 6 }}>ml</span>
              </div>
              <div style={{ fontSize: 11, color: "#B0A896", marginTop: 6 }}>
                = {testIu.toFixed(0)} IU · IM injection
              </div>

              {/* Primary: IM syringe visual (used for testosterone) */}
              <IMSyringe doseMl={testMl} color="#C8A876" />

              {/* Alternative: insulin syringe option for sub-1ml doses */}
              {testMl > 0 && testMl <= 1 && (
                <div style={{ marginTop: 20 }}>
                  <div style={{
                    fontSize: 8, color: "#9A9488", letterSpacing: 2,
                    textTransform: "uppercase", marginBottom: 4,
                    padding: "4px 8px",
                    background: "rgba(255,255,255,0.02)",
                    border: "0.5px solid rgba(255,255,255,0.06)",
                    borderRadius: 4,
                    display: "inline-block",
                  }}>Alternative — small dose</div>
                  <InsulinSyringe doseIu={testIu} color="#C8A876" />
                </div>
              )}

              {/* Warning if dose exceeds 3ml syringe */}
              {testMl > 3 && (
                <div style={{
                  marginTop: 16, padding: "10px 12px",
                  background: "rgba(200,126,126,0.06)",
                  border: "0.5px solid rgba(200,126,126,0.3)",
                  borderRadius: 6,
                  fontSize: 9, color: "#C87E7E",
                }}>
                  ⚠ Volume exceeds 3ml — consider splitting into multiple injections or use higher concentration oil
                </div>
              )}

              {/* Safety notes */}
              <div style={{
                marginTop: 18, padding: "10px 12px",
                background: "rgba(255,255,255,0.02)",
                border: "0.5px solid rgba(255,255,255,0.06)",
                borderRadius: 6,
                fontSize: 9, color: "#B0A896", lineHeight: 1.6, letterSpacing: 0.3,
              }}>
                <div style={{ color: "#C8A876", marginBottom: 4 }}>ℹ INJECTION NOTES</div>
                • Intramuscular (IM) — glute, quad, or ventrogluteal<br />
                • 23g–25g needle, 1" to 1.5" length<br />
                • Use a separate draw needle (18g) for drawing, then swap to 25g for injection<br />
                • Warm vial in hand 30s before drawing<br />
                • Aspirate before injecting to avoid vascular push<br />
                • Rotate sites weekly
              </div>
            </div>
          )}

          {/* Quick reference table */}
          <div style={{
            marginTop: 20,
            background: GLASS.bg,
            backdropFilter: GLASS.blur,
            WebkitBackdropFilter: GLASS.blur,
            border: GLASS.border,
            borderRadius: 8,
            padding: 14,
          }}>
            <div style={{ fontSize: 9, color: "#9A9488", letterSpacing: 2, marginBottom: 10, textTransform: "uppercase" }}>
              Quick Reference — {testConc}mg/ml
            </div>
            {[100, 150, 200, 250, 300, 500].map(mg => {
              const ml = testConcNum > 0 ? mg / testConcNum : 0;
              const iu = ml * 100;
              return (
                <div key={mg} style={{
                  display: "flex", justifyContent: "space-between",
                  padding: "6px 0",
                  borderBottom: "0.5px solid rgba(255,255,255,0.04)",
                }}>
                  <span style={{ fontSize: 11, color: "#B0A896" }}>{mg} mg</span>
                  <span style={{ fontSize: 11, color: "#C8A876" }}>
                    {ml.toFixed(2)} ml · {iu.toFixed(0)} IU
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

function TierBadge({ tier }) {
  const t = TIERS[tier];
  return (
    <div style={{
      display: "inline-flex", alignItems: "center", gap: 6,
      padding: "3px 8px",
      background: t.bg,
      backdropFilter: GLASS.blur,
      WebkitBackdropFilter: GLASS.blur,
      border: `0.5px solid ${t.border}`,
      borderRadius: 4,
      fontSize: 9, letterSpacing: 1.5, fontWeight: 700,
      color: t.color,
      boxShadow: `0 0 12px ${t.color}20`,
    }}>
      <span style={{ fontSize: 11, lineHeight: 1 }}>●</span>
      {tier} · {t.label}
    </div>
  );
}

function PeptideCard({ peptide, expanded, onToggle }) {
  const cat = CATEGORIES.find(c => c.id === peptide.category);
  const t = TIERS[peptide.tier];
  return (
    <div style={{
      ...GLASS_PANEL,
      borderRadius: 10,
      marginBottom: 10,
      border: `0.5px solid ${t.border}`,
      overflow: "hidden",
      transition: "all 0.3s",
      boxShadow: expanded
        ? `${GLASS.shadow}, 0 0 24px ${t.color}15`
        : GLASS.shadow,
    }}>
      <button onClick={onToggle} style={{
        width: "100%", padding: "14px 16px",
        background: "none", border: "none", cursor: "pointer",
        textAlign: "left", fontFamily: MONO, color: "inherit",
      }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12 }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4, flexWrap: "wrap" }}>
              <div style={{ fontSize: 14, color: "#E8E0D0", fontWeight: 700 }}>{peptide.name}</div>
              <div style={{ fontSize: 9, color: cat.color, letterSpacing: 1.5, textTransform: "uppercase" }}>{cat.label}</div>
            </div>
            {peptide.aka && (
              <div style={{ fontSize: 10, color: "#9A9488", marginBottom: 6, letterSpacing: 0.5 }}>
                {peptide.aka}
              </div>
            )}
            <TierBadge tier={peptide.tier} />
          </div>
          <div style={{
            fontSize: 16, color: t.color, opacity: 0.6,
            transform: expanded ? "rotate(180deg)" : "rotate(0deg)",
            transition: "transform 0.3s",
          }}>▾</div>
        </div>
        <div style={{ fontSize: 11, color: "#B0A896", marginTop: 10, lineHeight: 1.5 }}>
          {peptide.summary}
        </div>
      </button>

      {expanded && (
        <div style={{
          padding: "0 16px 16px",
          borderTop: "0.5px solid rgba(255,255,255,0.04)",
          marginTop: 4,
        }}>
          <div style={{ marginTop: 14 }}>
            <div style={{ fontSize: 9, color: "#9A9488", letterSpacing: 2, marginBottom: 4, textTransform: "uppercase" }}>Mechanism</div>
            <div style={{ fontSize: 11, color: "#C8A876" }}>{peptide.mechanism}</div>
          </div>

          <div style={{ marginTop: 14 }}>
            <div style={{ fontSize: 9, color: "#9A9488", letterSpacing: 2, marginBottom: 4, textTransform: "uppercase" }}>FDA Status</div>
            <div style={{ fontSize: 11, color: t.color }}>{peptide.fda}</div>
          </div>

          <div style={{ marginTop: 14 }}>
            <div style={{ fontSize: 9, color: "#9A9488", letterSpacing: 2, marginBottom: 6, textTransform: "uppercase" }}>Key Trials</div>
            {peptide.trials.map((trial, i) => (
              <div key={i} style={{
                fontSize: 10, color: "#B0A896", lineHeight: 1.6,
                padding: "4px 0 4px 12px",
                borderLeft: `1px solid ${t.color}33`,
                marginBottom: 2,
              }}>{trial}</div>
            ))}
          </div>

          <div style={{ marginTop: 14 }}>
            <div style={{ fontSize: 9, color: "#9A9488", letterSpacing: 2, marginBottom: 4, textTransform: "uppercase" }}>Safety</div>
            <div style={{ fontSize: 10, color: "#B0A896", lineHeight: 1.5 }}>{peptide.safety}</div>
          </div>

          <div style={{ marginTop: 14 }}>
            <a href={peptide.source} target="_blank" rel="noopener noreferrer" style={{
              display: "inline-block",
              fontSize: 9, color: t.color, letterSpacing: 1.5,
              padding: "6px 12px",
              background: t.bg,
              backdropFilter: GLASS.blur,
              WebkitBackdropFilter: GLASS.blur,
              border: `0.5px solid ${t.border}`,
              borderRadius: 4,
              textDecoration: "none",
              textTransform: "uppercase",
              fontWeight: 700,
            }}>View Source →</a>
          </div>
        </div>
      )}
    </div>
  );
}

function ResearchView() {
  const [expanded, setExpanded] = useState(null);
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [search, setSearch] = useState("");

  const filtered = filterPeptides(PEPTIDES, {
    category: selectedCategory,
    search,
  }).sort((a, b) => TIERS[a.tier].rank - TIERS[b.tier].rank);

  const tierCounts = Object.keys(TIERS).reduce((acc, tier) => {
    acc[tier] = PEPTIDES.filter(p => p.tier === tier).length;
    return acc;
  }, {});

  return (
    <div>
      <div style={{ marginBottom: 16 }}>
        <div style={{ fontSize: 10, color: "#9A9488", letterSpacing: 3, marginBottom: 4, textTransform: "uppercase" }}>
          Human Trial Database
        </div>
        <div style={{ fontSize: 18, color: "#C8A876", fontWeight: 700, marginBottom: 4, textShadow: "0 0 20px rgba(200,168,118,0.25)" }}>
          {PEPTIDES.length} PEPTIDES
        </div>
        <div style={{ fontSize: 10, color: "#7A7468" }}>
          Evidence from PubMed · ClinicalTrials.gov · NEJM · PMC
        </div>
      </div>

      {/* Search */}
      <input
        type="text"
        value={search}
        onChange={e => setSearch(e.target.value)}
        placeholder="Search peptides, mechanisms, brands..."
        style={{ ...INPUT, marginBottom: 12 }}
      />

      {/* Category filter chips */}
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 12, overflowX: "auto" }}>
        {CATEGORIES.map(c => {
          const active = selectedCategory === c.id;
          return (
            <button key={c.id} onClick={() => setSelectedCategory(c.id)} style={{
              padding: "6px 12px",
              background: active ? `${c.color}18` : "rgba(255,255,255,0.02)",
              backdropFilter: GLASS.blur,
              WebkitBackdropFilter: GLASS.blur,
              border: active ? `0.5px solid ${c.color}80` : GLASS.borderSubtle,
              borderRadius: 20,
              color: active ? c.color : "#555",
              fontSize: 9, letterSpacing: 1.5, cursor: "pointer", fontFamily: MONO,
              whiteSpace: "nowrap",
              transition: "all 0.2s",
              boxShadow: active ? `0 0 12px ${c.color}25` : "none",
            }}>{c.label}</button>
          );
        })}
      </div>

      {/* Tier legend */}
      <div style={{
        ...GLASS_PANEL,
        borderRadius: 8, padding: "10px 12px", marginBottom: 16,
      }}>
        <div style={{ fontSize: 9, color: "#9A9488", letterSpacing: 2, marginBottom: 8, textTransform: "uppercase" }}>Evidence Tiers</div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
          {Object.entries(TIERS).map(([tier, t]) => (
            <div key={tier} style={{
              fontSize: 9, color: t.color,
              padding: "3px 8px",
              background: t.bg,
              border: `0.5px solid ${t.border}`,
              borderRadius: 3,
              letterSpacing: 1,
            }}>{tier} · {tierCounts[tier]}</div>
          ))}
        </div>
      </div>

      {/* Results */}
      {filtered.length === 0 ? (
        <div style={{
          ...GLASS_PANEL,
          padding: 24, textAlign: "center",
          fontSize: 11, color: "#9A9488",
        }}>No peptides match your filters</div>
      ) : (
        <>
          <div style={{ fontSize: 10, color: "#7A7468", marginBottom: 10, letterSpacing: 1 }}>
            {filtered.length} RESULT{filtered.length !== 1 ? "S" : ""}
          </div>
          {filtered.map(p => (
            <PeptideCard
              key={p.id}
              peptide={p}
              expanded={expanded === p.id}
              onToggle={() => setExpanded(expanded === p.id ? null : p.id)}
            />
          ))}
        </>
      )}
    </div>
  );
}

function Dashboard({ onLogout }) {
  const [view, setView] = useState("home");
  const [logs, setLogs] = useState(() => {
    try { return JSON.parse(localStorage.getItem("perf_logs") || "[]"); } catch { return []; }
  });
  const [symptoms, setSymptoms] = useState(() => {
    try { return JSON.parse(localStorage.getItem("perf_symptoms") || "[]"); } catch { return []; }
  });
  const [loading] = useState(false);
  const [cycleStart] = useState(() => localStorage.getItem("cycle_start") || todayStr());
  const [selectedCompound, setSelectedCompound] = useState(COMPOUNDS[0]);
  const [dose, setDose] = useState("");
  const [site, setSite] = useState(INJECTION_SITES[0]);
  const [logDate, setLogDate] = useState(todayStr());
  const [notes, setNotes] = useState("");
  const [symptomDate, setSymptomDate] = useState(todayStr());
  const [symptomScores, setSymptomScores] = useState({});
  const [symptomNotes, setSymptomNotes] = useState("");
  const [bpSys, setBpSys] = useState("");
  const [bpDia, setBpDia] = useState("");
  const [migrationToast] = useState("");

  // Persist to localStorage (vault mode will override this when auth is re-enabled)
  useEffect(() => { localStorage.setItem("perf_logs", JSON.stringify(logs)); }, [logs]);
  useEffect(() => { localStorage.setItem("perf_symptoms", JSON.stringify(symptoms)); }, [symptoms]);

  const cycleWeek = Math.max(1, Math.ceil((new Date() - new Date(cycleStart)) / (7 * 24 * 60 * 60 * 1000)));
  const recentLogs = logs.slice(0, 8);
  const recentSymptoms = symptoms.slice(0, 5);
  const todayLogs = logs.filter(l => l.date === todayStr());

  const addLog = () => {
    if (!dose) return;
    setLogs([{
      id: Date.now(),
      date: logDate,
      compound: selectedCompound,
      dose: parseFloat(dose),
      site,
      notes,
    }, ...logs]);
    setDose("");
    setNotes("");
  };

  const addSymptoms = () => {
    setSymptoms([{
      id: Date.now(),
      date: symptomDate,
      scores: { ...symptomScores },
      bp: bpSys && bpDia ? `${bpSys}/${bpDia}` : null,
      notes: symptomNotes,
    }, ...symptoms]);
    setSymptomScores({});
    setBpSys("");
    setBpDia("");
    setSymptomNotes("");
  };

  const TABS = [
    { id: "home", label: "HOME" },
    { id: "stack", label: "STACK" },
    { id: "log", label: "LOG" },
    { id: "symptoms", label: "HEALTH" },
    { id: "blog", label: "BLOG" },
    { id: "calc", label: "CALC" },
  ];

  const compoundBtn = (c) => ({
    padding: "7px 12px",
    background: selectedCompound.id === c.id ? `${c.color}15` : "rgba(255,255,255,0.02)",
    backdropFilter: GLASS.blur,
    WebkitBackdropFilter: GLASS.blur,
    border: selectedCompound.id === c.id ? `0.5px solid ${c.color}80` : GLASS.borderSubtle,
    borderRadius: 6,
    color: selectedCompound.id === c.id ? c.color : "#555",
    fontSize: 10, letterSpacing: 1, cursor: "pointer", fontFamily: MONO,
    transition: "all 0.2s",
    boxShadow: selectedCompound.id === c.id ? `0 0 12px ${c.color}20` : "none",
  });

  const siteBtn = (s) => ({
    padding: "7px 12px",
    background: site === s ? "rgba(200,168,118,0.08)" : "rgba(255,255,255,0.02)",
    backdropFilter: GLASS.blur,
    WebkitBackdropFilter: GLASS.blur,
    border: site === s ? "0.5px solid rgba(200,168,118,0.45)" : GLASS.borderSubtle,
    borderRadius: 6,
    color: site === s ? "#C8A876" : "#555",
    fontSize: 10, letterSpacing: 1, cursor: "pointer", fontFamily: MONO,
    transition: "all 0.2s",
  });

  if (loading) {
    return (
      <div style={{
        minHeight: "100vh",
        background: "#0A0A0A",
        color: "#E8E0D0",
        fontFamily: MONO,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        flexDirection: "column",
        gap: 12,
      }}>
        <div style={{ fontSize: 10, color: "#9A9488", letterSpacing: 3, textTransform: "uppercase" }}>Decrypting Vault</div>
        <div style={{ fontSize: 14, color: "#C8A876", letterSpacing: 1 }}>● ● ●</div>
      </div>
    );
  }

  return (
    <div style={{
      minHeight: "100vh",
      background: "#0A0A0A",
      color: "#E8E0D0",
      fontFamily: MONO,
      paddingBottom: 80,
      position: "relative",
      isolation: "isolate",
    }}>
      {/* Gradient mesh background — subtle depth without bleeding through cards */}
      <div style={{
        position: "fixed", inset: 0, zIndex: -1, pointerEvents: "none",
        background: `
          radial-gradient(ellipse at 15% 8%, rgba(138, 43, 226, 0.04) 0%, transparent 50%),
          radial-gradient(ellipse at 85% 20%, rgba(200, 168, 118, 0.035) 0%, transparent 48%),
          radial-gradient(ellipse at 50% 85%, rgba(59, 130, 246, 0.025) 0%, transparent 55%),
          #080810
        `,
      }} />

      {/* Sticky header */}
      <div style={{
        padding: "24px 20px 16px",
        borderBottom: "0.5px solid rgba(200,168,118,0.12)",
        background: "rgba(10,10,10,0.8)",
        backdropFilter: GLASS.blurHeavy,
        WebkitBackdropFilter: GLASS.blurHeavy,
        position: "sticky", top: 0, zIndex: 10,
      }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <div style={{ fontSize: 10, color: "#9A9488", letterSpacing: 3, textTransform: "uppercase" }}>Performance OS</div>
              <div style={{
                fontSize: 8, color: "#7EC87E", letterSpacing: 1.5,
                padding: "2px 6px",
                background: "rgba(126, 200, 126, 0.08)",
                border: "0.5px solid rgba(126, 200, 126, 0.3)",
                borderRadius: 3,
                textTransform: "uppercase",
              }}>🔒 ENCRYPTED</div>
            </div>
            <div style={{ fontSize: 22, fontWeight: 700, color: "#C8A876", letterSpacing: -0.5, textShadow: "0 0 30px rgba(200,168,118,0.3)", marginTop: 4 }}>STACK TRACKER</div>
          </div>
          <div style={{ display: "flex", alignItems: "flex-start", gap: 12 }}>
            <div style={{ textAlign: "right" }}>
              <div style={{ fontSize: 10, color: "#9A9488", letterSpacing: 2, textTransform: "uppercase" }}>Cycle Week</div>
              <div style={{ fontSize: 28, fontWeight: 700, color: "#C8A876", lineHeight: 1, textShadow: "0 0 20px rgba(200,168,118,0.25)" }}>{cycleWeek}</div>
            </div>
            {!BYPASS_AUTH && (
              <button onClick={onLogout} title="Sign out" style={{
                padding: "6px 8px",
                background: "rgba(255,255,255,0.03)",
                backdropFilter: GLASS.blur,
                WebkitBackdropFilter: GLASS.blur,
                border: "0.5px solid rgba(200,126,126,0.25)",
                borderRadius: 6,
                color: "#C87E7E",
                fontSize: 10, cursor: "pointer",
                fontFamily: MONO, letterSpacing: 1,
              }}>⏻</button>
            )}
          </div>
        </div>
        {migrationToast && (
          <div style={{
            marginTop: 12,
            padding: "8px 12px",
            background: "rgba(126, 200, 126, 0.08)",
            border: "0.5px solid rgba(126, 200, 126, 0.3)",
            borderRadius: 6,
            fontSize: 10, color: "#7EC87E",
            letterSpacing: 0.5,
          }}>✓ {migrationToast}</div>
        )}
        <div style={{ marginTop: 16, display: "flex", gap: 8, flexWrap: "wrap" }}>
          {todayLogs.length === 0
            ? <div style={{ fontSize: 11, color: "#7A7468", letterSpacing: 1 }}>NO PINS TODAY</div>
            : todayLogs.map(l => (
              <div key={l.id} style={{
                ...GLASS_PANEL,
                border: `0.5px solid ${l.compound.color}40`,
                borderRadius: 4, padding: "4px 10px",
                fontSize: 11, color: l.compound.color, letterSpacing: 1,
                boxShadow: `0 2px 12px ${l.compound.color}12`,
              }}>
                {l.compound.name} {l.dose}{l.compound.unit}
              </div>
            ))}
        </div>
      </div>

      {/* Nav tabs */}
      <div style={{
        display: "flex",
        borderBottom: "0.5px solid rgba(200,168,118,0.1)",
        background: "rgba(10,10,10,0.7)",
        backdropFilter: GLASS.blurHeavy,
        WebkitBackdropFilter: GLASS.blurHeavy,
        position: "sticky", top: 95, zIndex: 9,
      }}>
        {TABS.map(tab => (
          <button key={tab.id} onClick={() => setView(tab.id)} style={{
            flex: 1, padding: "14px 0", background: "none", border: "none",
            borderBottom: view === tab.id ? "2px solid #C8A876" : "2px solid transparent",
            color: view === tab.id ? "#C8A876" : "#9A9488",
            fontSize: 10, letterSpacing: 2, cursor: "pointer", fontFamily: MONO,
            fontWeight: view === tab.id ? 700 : 600,
            transition: "color 0.2s",
            textShadow: view === tab.id ? "0 0 20px rgba(200,168,118,0.4)" : "none",
          }}>{tab.label}</button>
        ))}
      </div>

      <div style={{ padding: 20 }}>
        {view === "home" && (
          <HomeView
            onQuickLog={(pin) => {
              setSelectedCompound(pin);
              setDose(String(pin.dose));
              setView("log");
            }}
            onNavigate={(tab) => setView(tab)}
          />
        )}
        {view === "stack" && (
          <StackBuilder onBack={() => setView("home")} />
        )}
        {view === "log" && (
          <div>
            <Lbl>Compound</Lbl>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 16 }}>
              {COMPOUNDS.map(c => (
                <button key={c.id} onClick={() => setSelectedCompound(c)} style={compoundBtn(c)}>{c.name}</button>
              ))}
            </div>
            <div style={{ display: "flex", gap: 10, marginBottom: 16 }}>
              <div style={{ flex: 1 }}>
                <Lbl>Dose ({selectedCompound.unit})</Lbl>
                <input type="number" value={dose} onChange={e => setDose(e.target.value)} placeholder="0" style={INPUT} />
              </div>
              <div style={{ flex: 1 }}>
                <Lbl>Date</Lbl>
                <input type="date" value={logDate} onChange={e => setLogDate(e.target.value)} style={INPUT} />
              </div>
            </div>
            <Lbl>Injection Site</Lbl>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 16 }}>
              {INJECTION_SITES.map(s => (
                <button key={s} onClick={() => setSite(s)} style={siteBtn(s)}>{s}</button>
              ))}
            </div>
            <Lbl>Notes (optional)</Lbl>
            <textarea value={notes} onChange={e => setNotes(e.target.value)} placeholder="Any observations..." rows={2}
              style={{ ...INPUT, resize: "none", marginBottom: 16 }} />
            <button onClick={addLog} style={{ ...GOLD_BTN, width: "100%", padding: 16, fontSize: 11, letterSpacing: 3 }}>LOG DOSE</button>
            {recentLogs.length > 0 && (
              <div style={{ marginTop: 32 }}>
                <Lbl>Recent Logs</Lbl>
                {recentLogs.map(log => (
                  <div key={log.id} style={{
                    display: "flex", justifyContent: "space-between", alignItems: "center",
                    padding: "12px 14px", marginBottom: 6,
                    ...GLASS_PANEL,
                    borderRadius: 6,
                    border: `0.5px solid ${log.compound.color}20`,
                  }}>
                    <div>
                      <div style={{ fontSize: 12, color: log.compound.color, marginBottom: 2 }}>{log.compound.name}</div>
                      <div style={{ fontSize: 10, color: "#7A7468" }}>{log.site}</div>
                    </div>
                    <div style={{ textAlign: "right" }}>
                      <div style={{ fontSize: 14, color: "#E8E0D0", fontWeight: 700 }}>{log.dose}{log.compound.unit}</div>
                      <div style={{ fontSize: 10, color: "#7A7468" }}>{formatDate(log.date)}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
        {view === "symptoms" && (
          <div>
            <Lbl>Date</Lbl>
            <input type="date" value={symptomDate} onChange={e => setSymptomDate(e.target.value)} style={{ ...INPUT, width: "auto", marginBottom: 20 }} />
            <Lbl>Rate 1-10</Lbl>
            {SYMPTOMS.map(s => (
              <div key={s.id} style={{ marginBottom: 16 }}>
                <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
                  <div style={{ fontSize: 11, color: "#B0A896" }}>{s.icon} {s.label}</div>
                  <div style={{ fontSize: 13, color: "#C8A876", fontWeight: 700 }}>{symptomScores[s.id] || "-"}</div>
                </div>
                <input type="range" min={1} max={10} value={symptomScores[s.id] || 5}
                  onChange={e => setSymptomScores({ ...symptomScores, [s.id]: parseInt(e.target.value) })}
                  style={{ width: "100%", accentColor: "#C8A876" }} />
              </div>
            ))}
            <Lbl>Blood Pressure (optional)</Lbl>
            <div style={{ display: "flex", gap: 10, alignItems: "center", marginBottom: 16 }}>
              <input type="number" value={bpSys} onChange={e => setBpSys(e.target.value)} placeholder="120" style={{ ...INPUT, width: 80, textAlign: "center" }} />
              <span style={{ color: "#7A7468" }}>/</span>
              <input type="number" value={bpDia} onChange={e => setBpDia(e.target.value)} placeholder="80" style={{ ...INPUT, width: 80, textAlign: "center" }} />
              <span style={{ fontSize: 11, color: "#7A7468" }}>mmHg</span>
            </div>
            <Lbl>Notes</Lbl>
            <textarea value={symptomNotes} onChange={e => setSymptomNotes(e.target.value)} placeholder="How are you feeling..." rows={3}
              style={{ ...INPUT, resize: "none", marginBottom: 20 }} />
            <button onClick={addSymptoms} style={{ ...GOLD_BTN, width: "100%", padding: 16, fontSize: 11, letterSpacing: 3 }}>SAVE CHECK-IN</button>
            {recentSymptoms.length > 0 && (
              <div style={{ marginTop: 32 }}>
                <Lbl>Recent Check-ins</Lbl>
                {recentSymptoms.map(s => (
                  <div key={s.id} style={{ ...GLASS_PANEL, borderRadius: 8, padding: 14, marginBottom: 10 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 10 }}>
                      <div style={{ fontSize: 11, color: "#B0A896" }}>{formatDate(s.date)}</div>
                      {s.bp && <div style={{ fontSize: 11, color: "#C87E7E", textShadow: "0 0 12px rgba(200,126,126,0.3)" }}>BP {s.bp}</div>}
                    </div>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                      {Object.entries(s.scores).map(([key, val]) => {
                        const sym = SYMPTOMS.find(x => x.id === key);
                        const color = val >= 7 ? "#7EC87E" : val >= 4 ? "#C8A876" : "#C87E7E";
                        return (
                          <div key={key} style={{
                            fontSize: 10, color,
                            background: `${color}0D`,
                            backdropFilter: GLASS.blur,
                            WebkitBackdropFilter: GLASS.blur,
                            border: `0.5px solid ${color}40`,
                            borderRadius: 4, padding: "3px 8px",
                          }}>{sym?.icon} {val}</div>
                        );
                      })}
                    </div>
                    {s.notes && <div style={{ fontSize: 11, color: "#7A7468", marginTop: 8 }}>{s.notes}</div>}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
        {view === "history" && (
          <div>
            <div style={{ fontSize: 10, color: "#9A9488", letterSpacing: 3, marginBottom: 20, textTransform: "uppercase" }}>Cycle Overview - Week {cycleWeek}</div>
            <div style={{ marginBottom: 28 }}>
              <Lbl>Total Doses Logged</Lbl>
              {COMPOUNDS.map(c => {
                const cLogs = logs.filter(l => l.compound.id === c.id);
                if (!cLogs.length) return null;
                const total = cLogs.reduce((a, b) => a + b.dose, 0);
                return (
                  <div key={c.id} style={{
                    display: "flex", justifyContent: "space-between", alignItems: "center",
                    padding: "10px 12px", marginBottom: 4,
                    ...GLASS_PANEL,
                    borderRadius: 6,
                    border: `0.5px solid ${c.color}18`,
                  }}>
                    <div style={{ fontSize: 12, color: c.color }}>{c.name}</div>
                    <div>
                      <span style={{ fontSize: 13, color: "#E8E0D0", fontWeight: 700 }}>{total}{c.unit}</span>
                      <span style={{ fontSize: 10, color: "#7A7468", marginLeft: 8 }}>{cLogs.length}x</span>
                    </div>
                  </div>
                );
              })}
              {logs.length === 0 && <div style={{ fontSize: 11, color: "#7A7468", padding: "20px 0" }}>No logs yet</div>}
            </div>
            {logs.length > 0 && (
              <div style={{ marginBottom: 28 }}>
                <Lbl>Injection Sites</Lbl>
                {INJECTION_SITES.map(siteName => {
                  const count = logs.filter(l => l.site === siteName).length;
                  if (!count) return null;
                  return (
                    <div key={siteName} style={{ marginBottom: 10 }}>
                      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 4 }}>
                        <div style={{ fontSize: 11, color: "#B0A896" }}>{siteName}</div>
                        <div style={{ fontSize: 11, color: "#9A9488" }}>{count}x</div>
                      </div>
                      <div style={{
                        background: "rgba(255,255,255,0.04)", borderRadius: 2, height: 3,
                        border: "0.5px solid rgba(255,255,255,0.06)",
                      }}>
                        <div style={{
                          width: `${(count / logs.length) * 100}%`,
                          background: "linear-gradient(90deg, #C8A876, #A8884E)",
                          height: 3, borderRadius: 2,
                          boxShadow: "0 0 8px rgba(200,168,118,0.4)",
                        }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
            {symptoms.filter(s => s.bp).length > 0 && (
              <div>
                <Lbl>BP Readings</Lbl>
                {symptoms.filter(s => s.bp).map(s => {
                  const sys = parseInt(s.bp.split("/")[0]);
                  const color = sys > 140 ? "#C87E7E" : sys > 130 ? "#C8A876" : "#7EC87E";
                  return (
                    <div key={s.id} style={{
                      display: "flex", justifyContent: "space-between",
                      padding: "10px 12px", marginBottom: 4,
                      ...GLASS_PANEL,
                      borderRadius: 6,
                      border: `0.5px solid ${color}25`,
                    }}>
                      <div style={{ fontSize: 11, color: "#9A9488" }}>{formatDate(s.date)}</div>
                      <div style={{ fontSize: 14, color, fontWeight: 700, textShadow: `0 0 12px ${color}40` }}>{s.bp}</div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
        {view === "blog" && (
          <ErrorBoundary>
            <BlogView />
          </ErrorBoundary>
        )}
        {view === "calc" && <CalcView />}
      </div>
    </div>
  );
}

export default function App() {
  const [authState, setAuthState] = useState(BYPASS_AUTH ? "ready" : "loading");

  useEffect(() => {
    if (BYPASS_AUTH) return;
    (async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (session) await supabase.auth.signOut();
      setAuthState("auth");
    })();
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") setAuthState("auth");
    });
    return () => subscription.unsubscribe();
  }, []);

  const handleAuthSuccess = () => setAuthState("ready");
  const handleLogout = async () => {
    if (BYPASS_AUTH) return;
    await vault.signOut();
    setAuthState("auth");
  };

  if (authState === "loading") {
    return (
      <div style={{
        minHeight: "100vh",
        background: "#0A0A0A",
        color: "#C8A876",
        fontFamily: MONO,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        fontSize: 10,
        letterSpacing: 3,
      }}>LOADING</div>
    );
  }

  if (authState === "auth") {
    return <AuthScreen onSuccess={handleAuthSuccess} />;
  }

  return <Dashboard onLogout={handleLogout} />;
}
