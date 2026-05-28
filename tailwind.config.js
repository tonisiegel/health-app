/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './app/**/*.{js,jsx,ts,tsx}',
    './components/**/*.{js,jsx,ts,tsx}',
  ],
  presets: [require('nativewind/preset')],
  theme: {
    extend: {
      colors: {
        bg: '#0F0F10',
        surface: '#1A1A1D',
        'surface-elevated': '#252528',
        border: '#2D2D31',
        text: '#F5F5F7',
        'text-secondary': '#A0A0A8',
        'text-tertiary': '#6B6B72',
        volleyball: '#3B82F6',
        strength: '#A78BFA',
        plyo: '#F59E0B',
        core: '#EC4899',
        mobility: '#10B981',
        knee: '#10B981',
        success: '#10B981',
        warning: '#F59E0B',
        danger: '#EF4444',
      },
      fontSize: {
        caption: '11px',
        small: '13px',
        body: '15px',
        heading: '18px',
        'heading-lg': '22px',
      },
    },
  },
  plugins: [],
}
