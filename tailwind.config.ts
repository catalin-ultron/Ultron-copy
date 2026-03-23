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
        background: "#141414",
        surface: "#181818",
        "surface-elevated": "#1e1e1e",
        "surface-hover": "#242424",
        border: "rgba(255, 255, 255, 0.08)",
        "border-light": "rgba(255, 255, 255, 0.12)",
        primary: "#DA4E24",
        "primary-hover": "#E8622C",
        "primary-muted": "rgba(218, 78, 36, 0.12)",
        secondary: "#0098F3",
        "secondary-muted": "rgba(0, 152, 243, 0.12)",
        accent: "#FF8918",
        success: "#34C759",
        "success-muted": "rgba(52, 199, 89, 0.12)",
        warning: "#FFD60A",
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
