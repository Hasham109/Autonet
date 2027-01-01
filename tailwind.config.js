/** @type {import('tailwindcss').Config} */
export default {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        canvas: "rgb(var(--bg-canvas) / <alpha-value>)",
        card: "rgb(var(--bg-card) / <alpha-value>)",
        surface: "rgb(var(--bg-surface) / <alpha-value>)",
        code: "rgb(var(--bg-code) / <alpha-value>)",
        terminal: "rgb(var(--bg-terminal) / <alpha-value>)",
        line: "rgb(var(--border-line) / <alpha-value>)",
        ink: "rgb(var(--text-primary) / <alpha-value>)",
        muted: "rgb(var(--text-secondary) / <alpha-value>)",
        emerald: { DEFAULT: "rgb(var(--accent-emerald) / <alpha-value>)" },
        amberx: "rgb(var(--accent-amber) / <alpha-value>)",
        sky: { DEFAULT: "rgb(var(--accent-sky) / <alpha-value>)" },
        cobalt: "rgb(var(--accent-cobalt) / <alpha-value>)",
        wan: "rgb(var(--accent-wan) / <alpha-value>)",
        danger: "rgb(var(--accent-danger) / <alpha-value>)",
      },
      fontFamily: {
        sans: ['"IBM Plex Sans"', "system-ui", "sans-serif"],
        mono: ['"JetBrains Mono"', "ui-monospace", "monospace"],
      },
    },
  },
  plugins: [],
};
