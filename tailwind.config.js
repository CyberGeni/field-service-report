/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Teachers', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'sans-serif'],
        display: ['Libre Franklin', 'sans-serif']
      },
      colors: {
        // The page behind every card, and the fill of steppers and tonal buttons
        page: '#f3f4f6',
        ink: '#111827'
      },
      // One radius per kind of surface: chips, controls, grouped lists, cards, sheets
      borderRadius: {
        chip: '10px',
        control: '14px',
        list: '20px',
        card: '24px',
        sheet: '28px'
      },
      boxShadow: {
        card: '0 1px 2px rgba(17,24,39,0.05)',
        knob: '0 1px 3px rgba(17,24,39,0.25)',
        step: '0 1px 2px rgba(17,24,39,0.08)',
        float: '0 8px 24px rgba(17,24,39,0.10)'
      },
      borderColor: {
        hair: 'rgba(17,24,39,0.06)'
      }
    }
  },
  plugins: []
};
