/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,jsx,ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        display: ['Caprasimo', 'Mitr', 'Georgia', 'serif'],
      },
      // nothing on the site goes below 13px
      fontSize: {
        xs: ['0.8125rem', '1.15rem'],
        sm: ['0.9375rem', '1.35rem'],
      },
      colors: Object.fromEntries(
        ['ink', 'soft', 'card', 'inset', 'line', 'table', 'night', 'corn', 'leaf', 'beet'].map((c) => [c, `var(--${c})`]),
      ),
    },
  },
  // built at runtime from a prop in ui.tsx, so the scanner can't see them
  safelist: [{ pattern: /^(lid|btn)-/ }],
  plugins: [],
}
