/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        mint: {
          primary: '#5ED6C1',
          aqua: '#A7E9DC',
          light: '#DDF8F1',
          pale: '#F6FCFA',
          dark: '#167F70',
        },
        ink: {
          DEFAULT: '#172522',
          secondary: '#687A76',
        },
        border: {
          DEFAULT: '#E5EFEB',
        },
        status: {
          success: '#21A67A',
          warning: '#E5A545',
          error: '#E45C64',
        },
      },
      fontFamily: {
        sans: ['Inter', 'Manrope', 'system-ui', 'sans-serif'],
        display: ['Manrope', 'Inter', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      boxShadow: {
        card: '0 1px 2px rgba(23, 37, 34, 0.04), 0 8px 24px -4px rgba(23, 37, 34, 0.05)',
        soft: '0 10px 30px -10px rgba(22, 127, 112, 0.14)',
        pill: '0 4px 14px rgba(94, 214, 193, 0.28)',
        device: '0 24px 60px -15px rgba(23, 37, 34, 0.18), 0 8px 24px -8px rgba(23, 37, 34, 0.08)',
      },
    },
  },
  plugins: [],
};
