// Protocol / Stack data layer
// Handles the user's active protocol: compounds, doses, frequencies, cycle duration
// Plus helpers for schedule calculation and AI titration suggestions

import { PEPTIDES, TIERS } from "../peptideData";

const STORAGE_KEY = "stack_tracker_protocol";

// Frequency presets — how often a compound is injected
export const FREQUENCY_PRESETS = [
  { id: "daily", label: "Daily", timesPerWeek: 7, days: [0, 1, 2, 3, 4, 5, 6] },
  { id: "eod", label: "Every Other Day", timesPerWeek: 3.5, days: [1, 3, 5] },
  { id: "2x", label: "2x Per Week", timesPerWeek: 2, days: [1, 4] },
  { id: "3x", label: "3x Per Week", timesPerWeek: 3, days: [1, 3, 5] },
  { id: "weekly", label: "Weekly", timesPerWeek: 1, days: [1] },
  { id: "custom", label: "Custom", timesPerWeek: null, days: [] },
];

export const DAY_LABELS = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];

// Example protocol — shown as a demo when no real protocol exists yet
export const EXAMPLE_PROTOCOL = {
  id: "demo",
  name: "Summer Cruise 2026",
  startDate: (() => {
    const d = new Date();
    d.setDate(d.getDate() - 22); // started 22 days ago → week 4
    return d.toISOString().split("T")[0];
  })(),
  durationWeeks: 12,
  compounds: [
    {
      id: "test",
      name: "Testosterone E/C",
      color: "#C8A876",
      dose: 250,
      unit: "mg",
      frequency: "2x",
      days: [1, 4], // Mon, Thu
      time: "08:00",
      notes: "Alternate glute sites",
    },
    {
      id: "bpc157",
      name: "BPC-157",
      color: "#7EB8A4",
      dose: 500,
      unit: "mcg",
      frequency: "daily",
      days: [0, 1, 2, 3, 4, 5, 6],
      time: "07:00",
      notes: "SubQ abdomen — 30 day cycle",
      cycleDays: 30,
    },
    {
      id: "tb500",
      name: "TB-500",
      color: "#8BA7C7",
      dose: 5,
      unit: "mg",
      frequency: "weekly",
      days: [1],
      time: "08:00",
      notes: "Loading phase — first 4 weeks",
      cycleDays: 28,
    },
  ],
  createdAt: new Date().toISOString(),
};

// ===== Storage =====

export const getProtocol = () => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

export const saveProtocol = (protocol) => {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(protocol));
};

export const clearProtocol = () => {
  localStorage.removeItem(STORAGE_KEY);
};

// ===== Cycle calculations =====

export const getCycleWeek = (protocol) => {
  if (!protocol) return 0;
  const start = new Date(protocol.startDate);
  const now = new Date();
  const diff = now - start;
  const weeks = Math.floor(diff / (7 * 24 * 60 * 60 * 1000)) + 1;
  return Math.max(1, Math.min(weeks, protocol.durationWeeks));
};

export const getCycleDay = (protocol) => {
  if (!protocol) return 0;
  const start = new Date(protocol.startDate);
  const now = new Date();
  const diff = now - start;
  return Math.max(1, Math.floor(diff / (24 * 60 * 60 * 1000)) + 1);
};

export const getProgressPercent = (protocol) => {
  if (!protocol) return 0;
  const day = getCycleDay(protocol);
  const totalDays = protocol.durationWeeks * 7;
  return Math.min(100, Math.round((day / totalDays) * 100));
};

export const getRemainingDays = (protocol) => {
  if (!protocol) return 0;
  const day = getCycleDay(protocol);
  const totalDays = protocol.durationWeeks * 7;
  return Math.max(0, totalDays - day);
};

// ===== Schedule calculations =====

export const getTodaysScheduledPins = (protocol) => {
  if (!protocol) return [];
  const today = new Date().getDay();
  return protocol.compounds.filter((c) => {
    if (c.frequency === "daily") return true;
    return Array.isArray(c.days) && c.days.includes(today);
  });
};

export const getWeekSchedule = (protocol) => {
  // Returns an array of 7 days with scheduled compounds
  if (!protocol) return [];
  const today = new Date();
  const startOfWeek = new Date(today);
  startOfWeek.setDate(today.getDate() - today.getDay()); // start from Sunday

  return Array.from({ length: 7 }, (_, i) => {
    const day = new Date(startOfWeek);
    day.setDate(startOfWeek.getDate() + i);
    const dow = day.getDay();
    const compounds = protocol.compounds.filter((c) => {
      if (c.frequency === "daily") return true;
      return Array.isArray(c.days) && c.days.includes(dow);
    });
    return {
      date: day,
      dow,
      label: DAY_LABELS[dow],
      isToday: day.toDateString() === today.toDateString(),
      compounds,
    };
  });
};

// ===== AI titration suggestions =====
// Rule-based for now. Later we wire this up to Claude API with
// { protocol, recentSymptoms, bloodwork, research DB } as context.

export const getAiSuggestions = (protocol, recentSymptoms = []) => {
  if (!protocol) return [];
  const suggestions = [];

  for (const compound of protocol.compounds) {
    // Try to match this compound against the research database
    const peptide = PEPTIDES.find((p) => {
      const name = compound.name.toLowerCase();
      return (
        p.name.toLowerCase().includes(name) ||
        name.includes(p.name.toLowerCase().split(" ")[0]) ||
        (p.aka && p.aka.toLowerCase().includes(name.split(" ")[0]))
      );
    });

    if (!peptide) continue;

    const tier = TIERS[peptide.tier];

    // Evidence tier warnings
    if (peptide.tier === "D") {
      suggestions.push({
        compound: compound.name,
        color: compound.color,
        type: "caution",
        icon: "⚠",
        title: "Preclinical evidence only",
        message: `${compound.name} has no human trials. Dose conservatively and monitor symptoms weekly.`,
      });
    } else if (peptide.tier === "F") {
      suggestions.push({
        compound: compound.name,
        color: compound.color,
        type: "warning",
        icon: "⚠",
        title: "Failed/withdrawn compound",
        message: `${compound.name}: ${peptide.safety}`,
      });
    }

    // Symptom-based titration hints
    if (recentSymptoms.length >= 3) {
      const recent = recentSymptoms.slice(0, 5);
      const avgEnergy = recent.reduce((sum, s) => sum + (s.scores?.energy || 5), 0) / recent.length;
      const avgMood = recent.reduce((sum, s) => sum + (s.scores?.mood || 5), 0) / recent.length;
      const avgRecovery = recent.reduce((sum, s) => sum + (s.scores?.recovery || 5), 0) / recent.length;

      if (avgEnergy < 4 && compound.id === "test") {
        suggestions.push({
          compound: compound.name,
          color: compound.color,
          type: "review",
          icon: "📊",
          title: "Low energy trend",
          message: `Energy avg ${avgEnergy.toFixed(1)}/10 last ${recent.length} check-ins. Consider pulling labs before adjusting ${compound.name}.`,
        });
      }

      if (avgRecovery < 5 && (compound.id === "bpc157" || compound.id === "tb500")) {
        suggestions.push({
          compound: compound.name,
          color: compound.color,
          type: "increase",
          icon: "↑",
          title: "Recovery lagging",
          message: `Recovery scores avg ${avgRecovery.toFixed(1)}/10. ${compound.name} is used for repair — consider a 2-week extension at current dose before titrating.`,
        });
      }

      if (avgMood < 4) {
        suggestions.push({
          compound: "General",
          color: "#C87E7E",
          type: "caution",
          icon: "⚠",
          title: "Mood declining",
          message: `Mood avg ${avgMood.toFixed(1)}/10. Check E2, prolactin, and sleep before protocol changes.`,
        });
      }
    }
  }

  return suggestions;
};
