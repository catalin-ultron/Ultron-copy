/**
 * Canvas Design Tokens
 *
 * Shared constants for all canvas block components.
 * Three-tier border/surface system + standardized status colors.
 *
 * COLOR PHILOSOPHY:
 *   Brand accent (#DA4E24) is the single primary color.
 *   Status colors (emerald/amber/red) appear ONLY for semantic meaning.
 *   Everything else is white at varying opacities.
 *   No decorative colors — premium means restraint.
 */

// ─── BRAND ──────────────────────────────────────────────────
export const brand = {
  hex: "#DA4E24",
  text: "text-[#DA4E24]",
  bg: "bg-[#DA4E24]/[0.06]",
  border: "border-[#DA4E24]/[0.12]",
  /** For icon containers in summary headers */
  iconBox: "bg-[#DA4E24]/[0.08] border border-[#DA4E24]/[0.12]",
} as const;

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
// These are the ONLY colors besides brand. Use ONLY for semantic status.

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
  neutral: {
    text: "text-white/40",
    bg: "bg-white/[0.03]",
    border: "border-white/[0.06]",
    dot: "bg-white/30",
    fill: "rgba(255,255,255,0.3)",
  },
} as const;

// ─── SCORE COLOR ───────────────────────────────────────────
// Returns a status key based on a 0-100 score.

export function scoreStatus(score: number): keyof typeof status {
  if (score >= 75) return "good";
  if (score >= 50) return "warning";
  return "critical";
}

// ─── PLATFORM COLORS ──────────────────────────────────────
// Only for platform-branded icons. These are not "our" colors.
export const platform = {
  linkedin: "#0A66C2",
  twitter: "#1DA1F2",
  instagram: "#E4405F",
  blog: "#DA4E24",
} as const;

// ─── TYPOGRAPHY SCALE ──────────────────────────────────────
// Reference only — use these class strings directly in components.
//
// Block title:    text-sm font-semibold text-white/90
// Section label:  text-xs font-semibold uppercase tracking-wider text-white/50
// Body text:      text-[12px] text-white/70
// Detail/meta:    text-[11px] text-white/40
// Micro label:    text-[10px] font-bold uppercase tracking-wider
// Badge:          text-[10px] font-semibold tabular-nums
