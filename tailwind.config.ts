import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        background: "#0D0D0D",
        surface: "#161616",
        "surface-elevated": "#1C1C1E",
        "surface-hover": "#222224",
        border: "#2A2A2C",
        "border-light": "#3A3A3C",
        primary: "#E8622C",
        "primary-hover": "#F07038",
        "primary-muted": "rgba(232, 98, 44, 0.12)",
        secondary: "#3B82F6",
        "secondary-muted": "rgba(59, 130, 246, 0.12)",
        accent: "#22D3EE",
        success: "#34C759",
        "success-muted": "rgba(52, 199, 89, 0.12)",
        warning: "#FFD60A",
        "warning-muted": "rgba(255, 214, 10, 0.12)",
        danger: "#FF453A",
        "danger-muted": "rgba(255, 69, 58, 0.12)",
        "text-primary": "#FFFFFF",
        "text-secondary": "#98989D",
        "text-tertiary": "#636366",
      },
      fontFamily: {
        heading: ["Outfit", "sans-serif"],
        body: ["IBM Plex Sans", "sans-serif"],
      },
      borderRadius: {
        "2xl": "16px",
        xl: "12px",
        lg: "10px",
      },
    },
  },
  plugins: [],
};
export default config;
