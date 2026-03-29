/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        display: ["'Playfair Display'", "serif"],
        body: ["'DM Sans'", "sans-serif"],
        mono: ["'JetBrains Mono'", "monospace"],
      },
      colors: {
        cream: "#F5F0E8",
        gold: {
          50: "#FFFBEB",
          100: "#FEF3C7",
          400: "#FBBF24",
          500: "#F59E0B",
          600: "#D97706",
        },
        ink: {
          900: "#1A1207",
          800: "#2D1F0A",
          700: "#3D2B0F",
        },
        jade: {
          500: "#10B981",
          600: "#059669",
        },
        ruby: {
          500: "#EF4444",
          600: "#DC2626",
        }
      },
    },
  },
  plugins: [],
}
