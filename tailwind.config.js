/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        warm: {
          canvas: '#FAF8F5',
          surface: '#FFFFFF',
          alt: '#F3EFE8',
          border: '#E7E1D6',
        },
        navy: {
          primary: '#1B365D',
          dark: '#122642',
          soft: '#EEF2F7',
        },
        cta: {
          terracotta: '#D96B27',
          terracottaDark: '#B8561B',
          terracottaSoft: '#FEF3EB',
          honey: '#D99B26',
          honeySoft: '#FEF9EC',
        },
        status: {
          green: '#2E7D5B',
          greenSoft: '#ECFDF5',
        },
      },
      fontFamily: {
        display: ['Plus Jakarta Sans', 'sans-serif'],
        sans: ['Inter', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
