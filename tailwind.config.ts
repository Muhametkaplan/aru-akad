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
        aru: {
          navy: "#0B2545",
          "navy-light": "#13315C",
          "navy-dark": "#06172E",
          blue: "#1D63B8",
          ice: "#0EA5E9",
          "ice-soft": "#E0F2FE",
          gold: "#C89B3C",
          "gold-soft": "#FEF3C7",
          snow: "#F8FAFC",
        },
      },
      fontFamily: {
        sans: ['"Segoe UI"', "Inter", "system-ui", "-apple-system", "sans-serif"],
        mono: ['"Cascadia Code"', '"Consolas"', "ui-monospace", "monospace"],
      },
      boxShadow: {
        card: "0 1px 3px rgba(11, 37, 69, 0.06), 0 1px 2px rgba(11, 37, 69, 0.04)",
        elevated: "0 10px 25px -5px rgba(11, 37, 69, 0.08), 0 4px 10px -2px rgba(11, 37, 69, 0.04)",
      },
    },
  },
  plugins: [],
};

export default config;
