import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: ["class"],
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/hooks/**/*.{js,ts,jsx,tsx}",
    "./src/lib/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        background: "#0A0A0A",
        surface: "#0A0A0A",
        "surface-elevated": "#0A0A0A",
        "surface-hover": "#141414",
        border: "rgba(255, 255, 255, 0.08)",
        "border-ultron": "rgba(255, 255, 255, 0.08)",
        "border-light": "rgba(255, 255, 255, 0.12)",
        primary: "#DA4E24",
        "primary-ultron": "#DA4E24",
        "primary-hover": "#E8622C",
        "primary-muted": "rgba(218, 78, 36, 0.12)",
        secondary: "#0098F3",
        "secondary-ultron": "#0098F3",
        "secondary-muted": "rgba(0, 152, 243, 0.12)",
        accent: "#FF8918",
        "accent-ultron": "#FF8918",
        success: "#34C759",
        "success-ultron": "#34C759",
        "success-muted": "rgba(52, 199, 89, 0.12)",
        warning: "#FFD60A",
        "warning-ultron": "#FFD60A",
        "warning-muted": "rgba(255, 214, 10, 0.12)",
        danger: "#FF453A",
        "danger-muted": "rgba(255, 69, 58, 0.12)",
        "text-primary": "#FFFFFF",
        "text-secondary": "rgba(255, 255, 255, 0.5)",
        "text-tertiary": "rgba(255, 255, 255, 0.3)",
        "text-ghost": "rgba(255, 255, 255, 0.08)",
      },
      fontFamily: {
        heading: ["Outfit", "sans-serif"],
        body: ["IBM Plex Sans", "sans-serif"],
        season: ["var(--font-season)"],
        mono: [
          "var(--font-martian-mono, ui-monospace)",
          "SFMono-Regular",
          "Menlo",
          "Monaco",
          "Consolas",
          '"Liberation Mono"',
          '"Courier New"',
          "monospace",
        ],
      },
      fontSize: {
        micro: "10px",
        caption: "12px",
        small: "13px",
        md: "16px",
      },
      spacing: {
        "4.5": "18px",
      },
      borderRadius: {
        "2xl": "16px",
        xl: "12px",
        lg: "10px",
      },
      keyframes: {
        logoSpin: {
          from: { transform: "rotate(0deg)" },
          to: { transform: "rotate(360deg)" },
        },
        "caret-blink": {
          "0%,70%,100%": { opacity: "1" },
          "20%,50%": { opacity: "0" },
        },
        "slide-left": {
          "0%": { transform: "translateX(0)" },
          "100%": { transform: "translateX(-50%)" },
        },
        "slide-right": {
          "0%": { transform: "translateX(-50%)" },
          "100%": { transform: "translateX(0)" },
        },
        "dash-animation": {
          from: { strokeDashoffset: "0" },
          to: { strokeDashoffset: "-24" },
        },
        "placeholder-pulse": {
          "0%, 100%": { opacity: "0.5" },
          "50%": { opacity: "0.8" },
        },
        "collapsible-down": {
          from: { height: "0" },
          to: { height: "var(--radix-collapsible-content-height)" },
        },
        "collapsible-up": {
          from: { height: "var(--radix-collapsible-content-height)" },
          to: { height: "0" },
        },
      },
      animation: {
        "logo-spin": "logoSpin 8s linear infinite",
        "caret-blink": "caret-blink 1.25s ease-out infinite",
        "slide-left": "slide-left 80s linear infinite",
        "slide-right": "slide-right 80s linear infinite",
        "dash-animation": "dash-animation 1.5s linear infinite",
        "placeholder-pulse": "placeholder-pulse 1.5s ease-in-out infinite",
        "collapsible-down": "collapsible-down 300ms cubic-bezier(0.4, 0, 0.2, 1)",
        "collapsible-up": "collapsible-up 300ms cubic-bezier(0.4, 0, 0.2, 1)",
      },
    },
  },
  plugins: [
    require("tailwindcss-animate"),
    require("@tailwindcss/typography"),
    require("tailwindcss/plugin")(
      ({ addVariant }: { addVariant: (name: string, definition: string) => void }) => {
        addVariant("hover-hover", "@media (hover: hover) and (pointer: fine) { &:hover }");
      }
    ),
  ],
};
export default config;
