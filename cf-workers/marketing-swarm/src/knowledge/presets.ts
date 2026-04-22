// ============================================================
// Preset system — ported from threads-carousel-claude-skill
// 5 fonts × 8 surfaces × 11 accents × 6 formats
// ============================================================

import type {
  FontId, FontStyle, SurfaceId, Surface, AccentId, Accent,
  FormatId, FormatPreset, StylePreset, BgType,
} from "../types.js";

export const FONT_STYLES: Record<FontId, FontStyle> = {
  minimal: {
    id: "minimal",
    name: "Minimal",
    fontFamily: "'Unbounded', sans-serif",
    hookFontFamily: "'Unbounded', sans-serif",
    googleImport: "@import url('https://fonts.googleapis.com/css2?family=Unbounded:wght@400;500;600;700;800;900&display=swap');",
  },
  editorial: {
    id: "editorial",
    name: "Editorial",
    fontFamily: "'Playfair Display', Georgia, serif",
    hookFontFamily: "'Playfair Display', Georgia, serif",
    googleImport: "@import url('https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@0,400;0,600;0,700;0,800;0,900;1,700&display=swap');",
  },
  clean: {
    id: "clean",
    name: "Clean",
    fontFamily: "'Outfit', 'Manrope', system-ui, sans-serif",
    hookFontFamily: "'Outfit', 'Manrope', system-ui, sans-serif",
    googleImport: "@import url('https://fonts.googleapis.com/css2?family=Outfit:wght@300;400;500;600;700;800;900&family=Manrope:wght@300;400;500;600;700;800&display=swap');",
  },
  mono: {
    id: "mono",
    name: "Mono",
    fontFamily: "'JetBrains Mono', monospace",
    hookFontFamily: "'JetBrains Mono', monospace",
    googleImport: "@import url('https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@300;400;500;600;700;800&display=swap');",
  },
  condensed: {
    id: "condensed",
    name: "Condensed",
    fontFamily: "'Oswald', sans-serif",
    hookFontFamily: "'Oswald', sans-serif",
    googleImport: "@import url('https://fonts.googleapis.com/css2?family=Oswald:wght@300;400;500;600;700&family=Manrope:wght@300;400;500;600;700&display=swap');",
  },
};

export const SURFACES: Record<SurfaceId, Surface> = {
  dark: {
    id: "dark",
    name: "Dark",
    bg: "#0A0A0A",
    textColor: "#F5F5F5",
    textSecondary: "rgba(245,245,245,0.5)",
    accentColor: "#F5F5F5",
  },
  white: {
    id: "white",
    name: "White",
    bg: "#FAFAFA",
    textColor: "#0B0B0B",
    textSecondary: "rgba(0,0,0,0.4)",
    accentColor: "#0B0B0B",
  },
  light: {
    id: "light",
    name: "Light",
    bg: "#F4F4F5",
    textColor: "#18181B",
    textSecondary: "rgba(24,24,27,0.5)",
    accentColor: "#18181B",
  },
  paper: {
    id: "paper",
    name: "Paper",
    bg: "#ECE2C8",
    textColor: "#3A2F1C",
    textSecondary: "rgba(58,47,28,0.55)",
    accentColor: "#78350F",
  },
  gradient: {
    id: "gradient",
    name: "Gradient",
    bg: "#1a1a2e",
    bgGradient: "linear-gradient(135deg, #6366F1 0%, #EC4899 50%, #F59E0B 100%)",
    textColor: "#F5F5F5",
    textSecondary: "rgba(255,255,255,0.7)",
    accentColor: "#F5F5F5",
  },
  pastel: {
    id: "pastel",
    name: "Pastel",
    bg: "#EDE9FE",
    textColor: "#1E1B4B",
    textSecondary: "rgba(30,27,75,0.45)",
    accentColor: "#6D28D9",
  },
  neon: {
    id: "neon",
    name: "Neon",
    bg: "#0F172A",
    bgGradient: "linear-gradient(160deg, #0F172A 0%, #1E1B4B 100%)",
    textColor: "#E0F2FE",
    textSecondary: "rgba(224,242,254,0.4)",
    accentColor: "#06B6D4",
  },
  ember: {
    id: "ember",
    name: "Ember",
    bg: "#0A0A0A",
    bgGradient: "radial-gradient(circle at 30% 20%, #8B0000 0%, #1A0606 45%, #0A0A0A 100%)",
    textColor: "#F5F5F4",
    textSecondary: "rgba(245,245,244,0.55)",
    accentColor: "#F5F5F4",
  },
};

export const ACCENTS: Record<AccentId, Accent> = {
  yellow:  { id: "yellow",  name: "Yellow",  color: "#FACC15" },
  red:     { id: "red",     name: "Red",     color: "#DC2626" },
  teal:    { id: "teal",    name: "Teal",    color: "#14B8A6" },
  coral:   { id: "coral",   name: "Coral",   color: "#FB7185" },
  orange:  { id: "orange",  name: "Orange",  color: "#F97316" },
  violet:  { id: "violet",  name: "Violet",  color: "#A78BFA" },
  lime:    { id: "lime",    name: "Lime",    color: "#D9F056" },
  blue:    { id: "blue",    name: "Blue",    color: "#3B82F6" },
  fuchsia: { id: "fuchsia", name: "Fuchsia", color: "#C026D3" },
  pink:    { id: "pink",    name: "Pink",    color: "#EC4899" },
  amber:   { id: "amber",   name: "Amber",   color: "#F59E0B" },
};

export const FORMAT_PRESETS: Record<FormatId, FormatPreset> = {
  "instagram-square": { id: "instagram-square", name: "Square 1:1",     w: 1080, h: 1080, platform: "Instagram, Facebook, LinkedIn" },
  "linkedin-square":  { id: "linkedin-square",  name: "LinkedIn PDF",   w: 1080, h: 1080, platform: "LinkedIn (PDF document)" },
  "threads-4x5":      { id: "threads-4x5",      name: "Threads 4:5",    w: 1080, h: 1350, platform: "Threads, Instagram" },
  "tiktok-9x16":      { id: "tiktok-9x16",      name: "TikTok 9:16",    w: 1080, h: 1920, platform: "TikTok, Reels, Shorts" },
  "story-9x16":       { id: "story-9x16",       name: "Story 9:16",     w: 1080, h: 1920, platform: "Instagram Stories" },
  "wide-16x9":        { id: "wide-16x9",        name: "Wide 16:9",      w: 1920, h: 1080, platform: "YouTube, Desktop" },
};

export function composePreset(
  font: FontStyle,
  surface: Surface,
  accent: Accent,
  format: FormatPreset,
  bgType: BgType = "none",
): StylePreset {
  return {
    id: `${font.id}-${surface.id}-${accent.id}`,
    name: `${font.name} / ${surface.name} / ${accent.name}`,
    format,
    bg: surface.bg,
    bgGradient: surface.bgGradient,
    textColor: surface.textColor,
    textSecondary: surface.textSecondary,
    accentColor: surface.accentColor,
    highlightColor: accent.color,
    fontFamily: font.fontFamily,
    hookFontFamily: font.hookFontFamily,
    googleImport: font.googleImport,
    bgType,
  };
}

// ============================================================
// Surface-aware defaults: which accents look good on which surfaces
// (filters the Director's choices to avoid ugly combos)
// ============================================================

export const SAFE_ACCENTS_BY_SURFACE: Record<SurfaceId, AccentId[]> = {
  dark:     ["orange", "teal", "lime", "blue", "yellow", "amber", "coral", "violet"],
  white:    ["red", "blue", "violet", "fuchsia", "pink", "orange"],
  light:    ["red", "blue", "violet", "fuchsia", "orange", "teal"],
  paper:    ["red", "orange", "amber", "teal"],
  gradient: ["yellow", "amber", "lime"],
  pastel:   ["violet", "fuchsia", "pink"],
  neon:     ["teal", "blue", "lime", "fuchsia"],
  ember:    ["amber", "yellow", "orange"],
};
