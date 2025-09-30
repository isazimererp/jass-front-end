/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        display: ['var(--font-display)'], // Kdam
        sans: ['var(--font-sans)'],       // Inter
      },
    },
  },
  plugins: [],
}
