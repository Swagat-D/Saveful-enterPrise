import type { Config } from "tailwindcss";

export default {
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        saveful: {
          cream: "#FAF7F0",
          beige: "#F5F1E8",
          green: {
            DEFAULT: "#2D5F4F",
            light: "#4A8070",
          },
          purple: {
            DEFAULT: "#A68FD9",
            light: "#C4B5E8",
          },
          orange: {
            DEFAULT: "#F7931E",
            light: "#FFB366",
          },
          pink: "#E8B4D9",
          black: "#1a1a1a",
          gray: "#6B6B6B",
        },
        // Saveful Savers (docs/savers/DESIGN.md §1–§2); mirrors app/globals.css `--color-savers-*`.
        savers: {
          blue: {
            DEFAULT: "#0060C7",
            mid: "#B3D5F9",
            tint: "#E6F2FF",
          },
          ribbon: "#007EFF",
          green: {
            DEFAULT: "#317248",
            tint: "#E3F3E8",
          },
          "orange-tint": "#FFEBD6",
          red: "#B3261E",
        },
        // Sell More (docs/savers/sell-more/DESIGN.md §1); mirrors app/globals.css `--color-sell-more*`.
        "sell-more": {
          DEFAULT: "#7E42FF",
          light: "#AB84FF",
          border: "#D9C8FF",
          tint: "#F1EAFF",
        },
      },
      fontFamily: {
        saveful: ["Saveful", "system-ui", "sans-serif"],
      },
    },
  },
  plugins: [],
} satisfies Config;
