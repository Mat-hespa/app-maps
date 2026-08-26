/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: "class",
  content: [
    "./src/**/*.{html,ts}",
  ],
  theme: {
    container: {
      center: true,
      padding: {
        DEFAULT: '1.5rem',
        lg: '1rem',
      },
      screens: {
        lg: '1024px',
        xl: '1326px',
      },
    },
    extend: {
      screens: {
        '2md': '1440px',
      },
      fontFamily: {
        sans: ['-apple-system', 'BlinkMacSystemFont', "'SF Pro Text'", "'Segoe UI'", 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        'red-glow': '0 4px 20px 0 rgba(192,57,43,0.5)',
        'red-glow-lg': '0 8px 32px rgba(192,57,43,0.45), 0 2px 8px rgba(0,0,0,0.4)',
        'elevated': '0 8px 24px rgba(0,0,0,0.5), 0 2px 6px rgba(0,0,0,0.3)',
        'modal': '0 20px 60px rgba(0,0,0,0.65), 0 8px 20px rgba(0,0,0,0.4)',
      },
      borderRadius: {
        'xl': '1rem',
        '2xl': '1rem',
        '3xl': '1.5rem',
        '4xl': '2rem',
      },
      colors: {
        base: '#08080f',
        dark: {
          900: '#08080f',
          800: '#0f0f1a',
          700: '#13131f',
          600: '#1a1a28',
          500: '#222234',
        },
        surface: {
          DEFAULT: 'rgba(255,255,255,0.04)',
          raised: 'rgba(255,255,255,0.07)',
          elevated: '#13131f',
        },
        red: {
          100: '#ffe5e5',
          200: '#fbbcbc',
          400: '#f87171',
          500: '#ef4444',
          600: '#e74c3c',
          700: '#c0392b',
          800: '#a4161a',
        },
        accent: {
          500: '#e74c3c',
          600: '#c0392b',
        },
        text: {
          primary: 'rgba(255,255,255,0.95)',
          secondary: 'rgba(255,255,255,0.50)',
          tertiary: 'rgba(255,255,255,0.28)',
          light: '#f3f4f6',
        },
      },
      scale: {
        '97': '0.97',
        '98': '0.98',
      },
      keyframes: {
        fadeUp: {
          '0%': { opacity: '0', transform: 'translateY(10px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        fadeIn: {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
      },
      animation: {
        'fade-up': 'fadeUp 0.35s cubic-bezier(0.25, 0.46, 0.45, 0.94) both',
        'fade-in': 'fadeIn 0.25s ease both',
      },
    },
  },
  plugins: [],
};
