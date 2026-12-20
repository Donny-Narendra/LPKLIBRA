/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          navy: '#0F172A',
          blue: '#1E3A8A',
          blueDark: '#00236F',
          blueLight: '#EFF6FF',
          green: '#16A34A',
          greenDark: '#15803D',
          greenLight: '#F0FDF4',
          canvas: '#F8FAFC',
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
