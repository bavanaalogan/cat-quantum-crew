/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        cat: {
          yellow: '#FFCD00',
          darkYellow: '#D4A800',
          black: '#111111',
          charcoal: '#1E1E1E',
          gray: '#2B2B2B'
        }
      }
    },
  },
  plugins: [],
}
