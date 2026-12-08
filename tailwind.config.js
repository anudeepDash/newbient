/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  safelist: [
    'text-neon-green', 'text-neon-blue', 'text-neon-pink', 'text-neon-purple',
    'text-yellow-400', 'text-white', 'text-red-400',
    'bg-neon-green/10', 'bg-neon-blue/10', 'bg-neon-pink/10', 'bg-neon-purple/10',
    'bg-yellow-400/10', 'border-neon-green/20', 'border-neon-blue/20',
    'border-neon-pink/20', 'border-neon-purple/20', 'border-yellow-400/20',
  ],
  theme: {
    extend: {
      colors: {
        dark: "#0B0F17",
        'neon-green': "#39FF14", // Updated to match logo
        'neon-pink': "#FF4F8B",
        'neon-blue': "#00F0FF",
        'neon-purple': "#A855F7",
        glass: "rgba(255, 255, 255, 0.05)",
      },
      fontFamily: {
        sans: ['Inter', 'sans-serif'],
        heading: ['Outfit', 'sans-serif'],
        signature: ['Caveat', 'cursive'],
      },
      boxShadow: {
        'neon-green': '0 0 2px #39FF14, 0 0 6px rgba(57, 255, 20, 0.25)',
        'neon-pink': '0 0 2px #FF4F8B, 0 0 6px rgba(255, 79, 139, 0.25)',
      },
      animation: {
        'glow-pulse': 'glow-pulse 2s infinite',
        // A page arriving (the app's tabs): a quick fade. Opacity only: a transform
        // would make the page's fixed bars move with it while it plays.
        'page-in': 'page-in 0.22s ease-out both',
        // Sheets (src/components/app/Sheet.jsx). Transform and opacity only, so they run on the GPU.
        'sheet-up': 'sheet-up 0.42s cubic-bezier(0.32, 0.72, 0, 1) backwards',
        'dialog-in': 'dialog-in 0.22s cubic-bezier(0.32, 0.72, 0, 1) backwards',
        'shade-in': 'shade-in 0.3s ease-out backwards',
        // The phone tab bar's active pill.
        'pill-in': 'pill-in 0.26s cubic-bezier(0.32, 0.72, 0, 1) backwards',
      },
      keyframes: {
        'glow-pulse': {
          '0%, 100%': { opacity: 1 },
          '50%': { opacity: 0.5 },
        },
        'page-in': {
          '0%': { opacity: 0 },
          '100%': { opacity: 1 },
        },
        'sheet-up': {
          '0%': { transform: 'translate3d(0, 100%, 0)' },
          '100%': { transform: 'translate3d(0, 0, 0)' },
        },
        'dialog-in': {
          '0%': { opacity: 0, transform: 'translate3d(0, 8px, 0) scale(0.97)' },
          '100%': { opacity: 1, transform: 'translate3d(0, 0, 0) scale(1)' },
        },
        'shade-in': {
          '0%': { opacity: 0 },
          '100%': { opacity: 1 },
        },
        'pill-in': {
          '0%': { opacity: 0, transform: 'scale(0.82)' },
          '100%': { opacity: 1, transform: 'scale(1)' },
        },
      },
    },
  },
  plugins: [],
}
