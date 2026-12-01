/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: 'class',
  content: ['./src/renderer/**/*.{html,js}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'monospace']
      },
      colors: {
        lab: {
          bg: '#070a0f',
          surface: '#0c111a',
          inset: '#121926',
          border: 'rgba(148, 163, 184, 0.14)',
          borderSoft: 'rgba(148, 163, 184, 0.08)',
          fg: '#e2e8f0',
          muted: '#94a3b8',
          accent: '#38bdf8',
          emerald: '#34d399',
          amber: '#fbbf24',
          rose: '#fb7185'
        }
      }
    }
  },
  plugins: []
};
