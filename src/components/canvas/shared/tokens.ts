/**
 * Canvas Design Tokens
 *
 * Shared constants for all canvas block components.
 * Three-tier border/surface system + standardized status colors.
 */

// ─── BORDER + SURFACE TIERS ────────────────────────────────
// Use these instead of ad-hoc opacity values.

export const surface = {
  /** Barely visible — nested cards, inner items */
  subtle: {
    border: "border-white/[0.06]",
    bg: "bg-white/[0.02]",
  },
  /** Default — cards, rows, cells */
  normal: {
    border: "border-white/[0.08]",
    bg: "bg-white/[0.03]",
  },
  /** Highlighted — hover states, active items, emphasis */
  emphasis: {
    border: "border-white/[0.12]",
    bg: "bg-white/[0.05]",
  },
} as const;

// ─── HOVER ─────────────────────────────────────────────────
// Standard hover class string to append on interactive cards.

export const hoverCard =
  "transition-all duration-200 hover:border-white/[0.12] hover:bg-white/[0.04]";

// ─── STATUS COLORS ─────────────────────────────────────────
// Unified status palette used across all blocks.

export const status = {
  good: {
    text: "text-emerald-400",
    bg: "bg-emerald-400/[0.06]",
    border: "border-emerald-400/[0.10]",
    dot: "bg-emerald-400",
    fill: "#34d399",
  },
  warning: {
    text: "text-amber-400",
    bg: "bg-amber-400/[0.06]",
    border: "border-amber-400/[0.10]",
    dot: "bg-amber-400",
    fill: "#fbbf24",
  },
  critical: {
    text: "text-red-400",
    bg: "bg-red-400/[0.06]",
    border: "border-red-400/[0.10]",
    dot: "bg-red-400",
    fill: "#f87171",
  },
  info: {
    text: "text-sky-400",
    bg: "bg-sky-400/[0.06]",
    border: "border-sky-400/[0.10]",
    dot: "bg-sky-400",
    fill: "#38bdf8",
  },
  neutral: {
    text: "text-white/40",
    bg: "bg-white/[0.03]",
    border: "border-white/[0.06]",
    dot: "bg-white/30",
    fill: "rgba(255,255,255,0.3)",
  },
} as const;

// ─── SEMANTIC COLORS ───────────────────────────────────────
// Named palette for specific block contexts.

export const semantic = {
  primary: "#DA4E24",
  secondary: "#0098F3",
  success: "#34C759",
  warning: "#FFD60A",
  danger: "#FF453A",
  accent: "#FF8918",
} as const;

// ─── SCORE COLOR ───────────────────────────────────────────
// Returns a status key based on a 0-100 score.

export function scoreStatus(score: number): keyof typeof status {
  if (score >= 75) return "good";
  if (score >= 50) return "warning";
  return "critical";
}

// ─── TYPOGRAPHY SCALE ──────────────────────────────────────
// Reference only — use these class strings directly in components.
//
// Block title:    text-sm font-semibold text-white/90
// Section label:  text-xs font-semibold uppercase tracking-wider text-white/50
// Body text:      text-[12px] text-white/70
// Detail/meta:    text-[11px] text-white/40
// Micro label:    text-[10px] font-bold uppercase tracking-wider
// Badge:          text-[10px] font-semibold tabular-nums
