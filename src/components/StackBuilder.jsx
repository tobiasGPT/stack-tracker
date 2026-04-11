// Stack Builder — define your active protocol
// Add compounds, doses, frequencies, duration. Saves to localStorage.

import { useState, useEffect } from "react";
import {
  getProtocol,
  saveProtocol,
  EXAMPLE_PROTOCOL,
  FREQUENCY_PRESETS,
  DAY_LABELS,
} from "../lib/protocol";
import { PEPTIDES, CATEGORIES, TIERS } from "../peptideData";

const MONO = "'DM Mono', 'Courier New', monospace";

const GLASS = {
  bg: "rgba(30, 30, 36, 0.82)",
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
  borderRadius: 12,
  boxShadow: GLASS.shadow,
};

const INPUT = {
  background: "rgba(255,255,255,0.04)",
  backdropFilter: GLASS.blur,
  WebkitBackdropFilter: GLASS.blur,
  border: "0.5px solid rgba(200,168,118,0.18)",
  borderRadius: 6,
  padding: "11px 14px",
  color: "#E8E0D0",
  fontSize: 13,
  fontFamily: MONO,
  outline: "none",
  width: "100%",
  boxSizing: "border-box",
};

const LABEL_STYLE = {
  fontSize: 8,
  color: "#9A9488",
  letterSpacing: 2,
  marginBottom: 6,
  textTransform: "uppercase",
};

// Gold set matching the existing Stack Tracker palette
const COLOR_PRESETS = [
  "#C8A876", "#7EB8A4", "#8BA7C7", "#B8907E", "#A89BC8",
  "#7EC8B8", "#C8B87E", "#C87E8B", "#8BC87E", "#C87EB8",
];

// Returns up to 6 peptides matching a typed query (name, aka, mechanism)
function searchPeptides(query) {
  if (!query || query.trim().length < 2) return [];
  const q = query.toLowerCase().trim();
  return PEPTIDES.filter((p) =>
    p.name.toLowerCase().includes(q) ||
    (p.aka && p.aka.toLowerCase().includes(q)) ||
    (p.mechanism && p.mechanism.toLowerCase().includes(q))
  ).slice(0, 6);
}

export default function StackBuilder({ onBack }) {
  const [protocol, setProtocol] = useState(null);
  const [saving, setSaving] = useState(false);
  const [savedToast, setSavedToast] = useState(false);
  const [activeAutocomplete, setActiveAutocomplete] = useState(null); // index of compound showing autocomplete

  useEffect(() => {
    const p = getProtocol() || { ...EXAMPLE_PROTOCOL };
    setProtocol(p);
  }, []);

  if (!protocol) return null;

  const updateMeta = (key, value) => {
    setProtocol({ ...protocol, [key]: value });
  };

  const updateCompound = (index, key, value) => {
    const compounds = [...protocol.compounds];
    compounds[index] = { ...compounds[index], [key]: value };
    setProtocol({ ...protocol, compounds });
  };

  const updateCompoundMulti = (index, updates) => {
    const compounds = [...protocol.compounds];
    compounds[index] = { ...compounds[index], ...updates };
    setProtocol({ ...protocol, compounds });
  };

  const addCompound = () => {
    const newCompound = {
      id: `custom_${Date.now()}`,
      name: "",
      color: COLOR_PRESETS[protocol.compounds.length % COLOR_PRESETS.length],
      dose: 0,
      unit: "mg",
      frequency: "weekly",
      days: [1],
      time: "08:00",
      notes: "",
    };
    setProtocol({ ...protocol, compounds: [...protocol.compounds, newCompound] });
  };

  const removeCompound = (index) => {
    if (!window.confirm("Remove this compound from your stack?")) return;
    const compounds = protocol.compounds.filter((_, i) => i !== index);
    setProtocol({ ...protocol, compounds });
  };

  const selectPeptideSuggestion = (index, peptide) => {
    const category = CATEGORIES.find((c) => c.id === peptide.category);
    updateCompoundMulti(index, {
      name: peptide.name,
      color: category?.color || "#C8A876",
    });
    setActiveAutocomplete(null);
  };

  const save = () => {
    setSaving(true);
    saveProtocol(protocol);
    setTimeout(() => {
      setSaving(false);
      setSavedToast(true);
      setTimeout(() => setSavedToast(false), 2500);
    }, 300);
  };

  return (
    <div>
      {/* ========== PROTOCOL METADATA ========== */}
      <div style={{ ...PANEL, padding: "18px 20px", marginBottom: 28 }}>
        <div style={{ ...LABEL_STYLE, marginBottom: 10 }}>Protocol Details</div>

        <input
          type="text"
          value={protocol.name}
          onChange={(e) => updateMeta("name", e.target.value)}
          placeholder="Protocol name (e.g. Summer Cruise 2026)"
          style={{
            ...INPUT,
            fontSize: 16,
            fontWeight: 700,
            color: "#C8A876",
            letterSpacing: -0.2,
          }}
        />

        <div style={{ display: "flex", gap: 10, marginTop: 12 }}>
          <div style={{ flex: 1 }}>
            <div style={LABEL_STYLE}>Start Date</div>
            <input
              type="date"
              value={protocol.startDate}
              onChange={(e) => updateMeta("startDate", e.target.value)}
              style={INPUT}
            />
          </div>
          <div style={{ flex: 1 }}>
            <div style={LABEL_STYLE}>Duration (weeks)</div>
            <input
              type="number"
              value={protocol.durationWeeks}
              onChange={(e) => updateMeta("durationWeeks", parseInt(e.target.value) || 12)}
              style={INPUT}
            />
          </div>
        </div>
      </div>

      {/* ========== COMPOUNDS LIST ========== */}
      <div style={{
        display: "flex", justifyContent: "space-between", alignItems: "center",
        marginBottom: 14, paddingLeft: 4,
      }}>
        <div style={{ fontSize: 10, color: "#9A9488", letterSpacing: 2, textTransform: "uppercase", fontWeight: 700 }}>
          Compounds · {protocol.compounds.length}
        </div>
      </div>

      {protocol.compounds.length === 0 && (
        <div style={{
          ...PANEL,
          padding: "30px 20px",
          textAlign: "center",
          marginBottom: 14,
        }}>
          <div style={{ fontSize: 11, color: "#9A9488", letterSpacing: 1 }}>
            No compounds in your stack yet
          </div>
        </div>
      )}

      {protocol.compounds.map((compound, i) => (
        <div key={i} style={{
          ...PANEL,
          marginBottom: 14,
          borderLeft: `3px solid ${compound.color}`,
          overflow: "hidden",
          boxShadow: `0 4px 14px rgba(0,0,0,0.5), inset 4px 0 16px -6px ${compound.color}40, inset 0 0.5px 0 rgba(255,255,255,0.08)`,
        }}>
          <div style={{ padding: "14px 16px" }}>
            {/* Header row with name + delete */}
            <div style={{ position: "relative" }}>
              <div style={{ display: "flex", gap: 8, marginBottom: activeAutocomplete === i ? 6 : 14 }}>
                <input
                  type="text"
                  value={compound.name}
                  onChange={(e) => {
                    updateCompound(i, "name", e.target.value);
                    setActiveAutocomplete(i);
                  }}
                  onFocus={() => setActiveAutocomplete(i)}
                  onBlur={() => {
                    // Delay so clicks on suggestions register before blur closes the panel
                    setTimeout(() => {
                      setActiveAutocomplete((prev) => (prev === i ? null : prev));
                    }, 150);
                  }}
                  placeholder="Start typing a peptide name..."
                  style={{
                    ...INPUT,
                    fontSize: 14,
                    fontWeight: 700,
                    color: compound.color,
                    border: `0.5px solid ${compound.color}40`,
                    flex: 1,
                  }}
                />
                <button
                  onClick={() => removeCompound(i)}
                  title="Remove compound"
                  style={{
                    padding: "0 14px",
                    background: "rgba(200,126,126,0.06)",
                    backdropFilter: GLASS.blur,
                    WebkitBackdropFilter: GLASS.blur,
                    border: "0.5px solid rgba(200,126,126,0.3)",
                    borderRadius: 6,
                    color: "#C87E7E",
                    fontSize: 14,
                    cursor: "pointer",
                    fontFamily: MONO,
                  }}
                >✕</button>
              </div>

              {/* Autocomplete suggestions panel */}
              {activeAutocomplete === i && searchPeptides(compound.name).length > 0 && (
                <div style={{
                  marginBottom: 14,
                  background: "rgba(15, 15, 20, 0.85)",
                  backdropFilter: "blur(32px) saturate(200%)",
                  WebkitBackdropFilter: "blur(32px) saturate(200%)",
                  border: "0.5px solid rgba(200, 168, 118, 0.25)",
                  borderRadius: 8,
                  overflow: "hidden",
                  boxShadow: "0 12px 32px rgba(0,0,0,0.6), 0 0 20px rgba(200,168,118,0.08)",
                }}>
                  <div style={{
                    padding: "8px 12px",
                    borderBottom: "0.5px solid rgba(255,255,255,0.04)",
                    display: "flex", justifyContent: "space-between", alignItems: "center",
                  }}>
                    <div style={{ fontSize: 8, color: "#B0A896", letterSpacing: 2, textTransform: "uppercase" }}>
                      From Research Database
                    </div>
                    <div style={{ fontSize: 8, color: "#9A9488", letterSpacing: 1 }}>
                      {searchPeptides(compound.name).length} match{searchPeptides(compound.name).length !== 1 ? "es" : ""}
                    </div>
                  </div>
                  {searchPeptides(compound.name).map((p) => {
                    const cat = CATEGORIES.find((c) => c.id === p.category);
                    const tier = TIERS[p.tier];
                    return (
                      <button
                        key={p.id}
                        onMouseDown={(e) => {
                          e.preventDefault(); // prevent input blur before click
                          selectPeptideSuggestion(i, p);
                        }}
                        style={{
                          width: "100%",
                          padding: "10px 12px",
                          background: "none",
                          border: "none",
                          borderBottom: "0.5px solid rgba(255,255,255,0.03)",
                          textAlign: "left",
                          cursor: "pointer",
                          fontFamily: MONO,
                          color: "#E8E0D0",
                          display: "flex", alignItems: "center", gap: 10,
                          transition: "background 0.15s",
                        }}
                        onMouseEnter={(e) => {
                          e.currentTarget.style.background = `${cat?.color || "#C8A876"}10`;
                        }}
                        onMouseLeave={(e) => {
                          e.currentTarget.style.background = "none";
                        }}
                      >
                        {/* Color dot */}
                        <div style={{
                          width: 8, height: 8, borderRadius: "50%",
                          background: cat?.color || "#C8A876",
                          boxShadow: `0 0 6px ${cat?.color || "#C8A876"}`,
                          flexShrink: 0,
                        }} />

                        {/* Name + aka */}
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontSize: 12, fontWeight: 700, color: "#E8E0D0", marginBottom: 2 }}>
                            {p.name}
                          </div>
                          {p.aka && (
                            <div style={{
                              fontSize: 9, color: "#B0A896",
                              overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap",
                            }}>{p.aka}</div>
                          )}
                        </div>

                        {/* Category + tier badges */}
                        <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 3, flexShrink: 0 }}>
                          <div style={{
                            fontSize: 7, fontWeight: 700, letterSpacing: 1,
                            color: cat?.color || "#C8A876",
                            padding: "2px 6px",
                            background: `${cat?.color || "#C8A876"}12`,
                            border: `0.5px solid ${cat?.color || "#C8A876"}40`,
                            borderRadius: 3,
                            textTransform: "uppercase",
                          }}>{cat?.label || p.category}</div>
                          <div style={{
                            fontSize: 7, fontWeight: 700, letterSpacing: 1,
                            color: tier.color,
                            padding: "2px 6px",
                            background: tier.bg,
                            border: `0.5px solid ${tier.border}`,
                            borderRadius: 3,
                          }}>{p.tier} · {tier.label}</div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Hint when < 2 chars */}
              {activeAutocomplete === i && compound.name.length > 0 && compound.name.length < 2 && (
                <div style={{
                  marginBottom: 14,
                  padding: "8px 12px",
                  background: "rgba(255,255,255,0.02)",
                  border: "0.5px solid rgba(255,255,255,0.04)",
                  borderRadius: 6,
                  fontSize: 9, color: "#9A9488", letterSpacing: 0.5,
                }}>
                  Type 2+ characters to search the database
                </div>
              )}
            </div>

            {/* Color picker */}
            <div style={LABEL_STYLE}>Color</div>
            <div style={{ display: "flex", gap: 6, marginBottom: 14, flexWrap: "wrap" }}>
              {COLOR_PRESETS.map((c) => (
                <button
                  key={c}
                  onClick={() => updateCompound(i, "color", c)}
                  style={{
                    width: 24,
                    height: 24,
                    borderRadius: "50%",
                    background: c,
                    border: compound.color === c
                      ? "2px solid #E8E0D0"
                      : "0.5px solid rgba(255,255,255,0.1)",
                    cursor: "pointer",
                    padding: 0,
                    boxShadow: compound.color === c ? `0 0 10px ${c}` : "none",
                    transition: "all 0.15s",
                  }}
                />
              ))}
            </div>

            {/* Dose + unit */}
            <div style={{ display: "flex", gap: 8, marginBottom: 14 }}>
              <div style={{ flex: 2 }}>
                <div style={LABEL_STYLE}>Dose</div>
                <input
                  type="number"
                  value={compound.dose}
                  onChange={(e) => updateCompound(i, "dose", parseFloat(e.target.value) || 0)}
                  placeholder="0"
                  style={INPUT}
                />
              </div>
              <div style={{ flex: 1.2 }}>
                <div style={LABEL_STYLE}>Unit</div>
                <div style={{ display: "flex", gap: 3 }}>
                  {["mg", "mcg", "iu"].map((u) => (
                    <button
                      key={u}
                      onClick={() => updateCompound(i, "unit", u)}
                      style={{
                        flex: 1,
                        padding: "11px 0",
                        background: compound.unit === u ? "rgba(200,168,118,0.12)" : "rgba(255,255,255,0.02)",
                        backdropFilter: GLASS.blur,
                        WebkitBackdropFilter: GLASS.blur,
                        border: compound.unit === u
                          ? "0.5px solid rgba(200,168,118,0.5)"
                          : "0.5px solid rgba(255,255,255,0.06)",
                        borderRadius: 6,
                        color: compound.unit === u ? "#C8A876" : "#555",
                        fontSize: 10,
                        fontWeight: 700,
                        cursor: "pointer",
                        fontFamily: MONO,
                      }}
                    >{u.toUpperCase()}</button>
                  ))}
                </div>
              </div>
            </div>

            {/* Frequency */}
            <div style={LABEL_STYLE}>Frequency</div>
            <div style={{ display: "flex", gap: 4, flexWrap: "wrap", marginBottom: 12 }}>
              {FREQUENCY_PRESETS.map((f) => (
                <button
                  key={f.id}
                  onClick={() => {
                    const updates = { frequency: f.id };
                    if (f.id !== "custom" && Array.isArray(f.days)) {
                      updates.days = [...f.days];
                    }
                    updateCompoundMulti(i, updates);
                  }}
                  style={{
                    padding: "7px 11px",
                    background: compound.frequency === f.id ? "rgba(200,168,118,0.12)" : "rgba(255,255,255,0.02)",
                    backdropFilter: GLASS.blur,
                    WebkitBackdropFilter: GLASS.blur,
                    border: compound.frequency === f.id
                      ? "0.5px solid rgba(200,168,118,0.5)"
                      : "0.5px solid rgba(255,255,255,0.06)",
                    borderRadius: 6,
                    color: compound.frequency === f.id ? "#C8A876" : "#555",
                    fontSize: 9,
                    fontWeight: 700,
                    letterSpacing: 1,
                    cursor: "pointer",
                    fontFamily: MONO,
                  }}
                >{f.label.toUpperCase()}</button>
              ))}
            </div>

            {/* Days of week picker */}
            <div style={LABEL_STYLE}>Inject on Days</div>
            <div style={{ display: "flex", gap: 4, marginBottom: 12 }}>
              {DAY_LABELS.map((day, idx) => {
                const isActive = Array.isArray(compound.days) && compound.days.includes(idx);
                return (
                  <button
                    key={idx}
                    onClick={() => {
                      const current = Array.isArray(compound.days) ? compound.days : [];
                      const newDays = isActive
                        ? current.filter((d) => d !== idx)
                        : [...current, idx].sort((a, b) => a - b);
                      updateCompound(i, "days", newDays);
                    }}
                    style={{
                      flex: 1,
                      padding: "9px 0",
                      background: isActive ? `${compound.color}18` : "rgba(255,255,255,0.02)",
                      backdropFilter: GLASS.blur,
                      WebkitBackdropFilter: GLASS.blur,
                      border: isActive
                        ? `0.5px solid ${compound.color}80`
                        : "0.5px solid rgba(255,255,255,0.06)",
                      borderRadius: 6,
                      color: isActive ? compound.color : "#555",
                      fontSize: 8,
                      fontWeight: 700,
                      letterSpacing: 1,
                      cursor: "pointer",
                      fontFamily: MONO,
                      boxShadow: isActive ? `0 0 8px ${compound.color}20` : "none",
                    }}
                  >{day}</button>
                );
              })}
            </div>

            {/* Time */}
            <div style={LABEL_STYLE}>Time of Day</div>
            <input
              type="time"
              value={compound.time || "08:00"}
              onChange={(e) => updateCompound(i, "time", e.target.value)}
              style={{ ...INPUT, marginBottom: 12 }}
            />

            {/* Notes */}
            <div style={LABEL_STYLE}>Notes (optional)</div>
            <textarea
              value={compound.notes || ""}
              onChange={(e) => updateCompound(i, "notes", e.target.value)}
              placeholder="Injection site, storage, cycle length, etc..."
              rows={2}
              style={{ ...INPUT, resize: "none", fontSize: 11 }}
            />
          </div>
        </div>
      ))}

      {/* ========== ADD COMPOUND ========== */}
      <button
        onClick={addCompound}
        style={{
          width: "100%",
          padding: "16px",
          background: "rgba(255,255,255,0.02)",
          backdropFilter: GLASS.blur,
          WebkitBackdropFilter: GLASS.blur,
          border: "0.5px dashed rgba(200,168,118,0.3)",
          borderRadius: 10,
          color: "#C8A876",
          fontSize: 10,
          letterSpacing: 2.5,
          fontWeight: 700,
          cursor: "pointer",
          fontFamily: MONO,
          marginBottom: 14,
          transition: "all 0.2s",
        }}
      >+ ADD COMPOUND</button>

      {/* ========== SAVE BUTTON ========== */}
      <button
        onClick={save}
        disabled={saving}
        style={{
          width: "100%",
          padding: "18px",
          background: savedToast
            ? "linear-gradient(135deg, #7EC87E 0%, #5EA85E 100%)"
            : "linear-gradient(135deg, #C8A876 0%, #A8884E 100%)",
          border: "none",
          borderRadius: 10,
          color: "#0A0A0A",
          fontSize: 11,
          letterSpacing: 3,
          fontWeight: 700,
          cursor: saving ? "wait" : "pointer",
          fontFamily: MONO,
          boxShadow: savedToast
            ? "0 4px 20px rgba(126,200,126,0.4), inset 0 1px 0 rgba(255,255,255,0.2)"
            : "0 4px 20px rgba(200,168,118,0.3), inset 0 1px 0 rgba(255,255,255,0.2)",
          opacity: saving ? 0.7 : 1,
          marginBottom: 12,
          transition: "all 0.3s",
        }}
      >
        {saving ? "SAVING..." : savedToast ? "✓ SAVED TO STACK" : "SAVE PROTOCOL"}
      </button>

      {onBack && (
        <button
          onClick={onBack}
          style={{
            width: "100%",
            padding: "12px",
            background: "transparent",
            border: "none",
            color: "#9A9488",
            fontSize: 9,
            letterSpacing: 2,
            fontWeight: 700,
            cursor: "pointer",
            fontFamily: MONO,
          }}
        >← BACK TO HOME</button>
      )}
    </div>
  );
}
