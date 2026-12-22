/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        canvas: "#0b1120",
        card: "#111827",
        line: "#1e293b",
        emerald: { DEFAULT: "#10b981" },
        amberx: "#f59e0b",
        sky: { DEFAULT: "#38bdf8" },
        wan: "#a855f7",
      },
      fontFamily: {
        sans: ["Inter", "system-ui", "sans-serif"],
        mono: ["JetBrains Mono", "ui-monospace", "monospace"],
      },
    },
  },
  plugins: [],
};
