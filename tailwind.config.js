/** @type {import('tailwindcss').Config} */
export default {
  content: [
    './index.html',
    './src/**/*.{js,ts,jsx,tsx}',
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        // "Stormy Morning" Palette + Deep Automotive Foundations
        storm: {
          950: '#0d151e', // Darkest background
          900: '#17222d', // Sidebar / Surface in dark mode
          800: '#22303e', // Card background in dark mode
          700: '#384959', // Stormy Morning Deep Charcoal Navy (#384959)
          600: '#4f6479',
          500: '#6a89a7', // Stormy Morning Slate Steel Blue (#6A89A7)
          400: '#88bdf2', // Stormy Morning Vibrant Sky Blue (#88BDF2)
          300: '#a5cef7',
          200: '#bdddfc', // Stormy Morning Ice Sky Blue (#BDDDFC)
          100: '#dcecfd',
          50:  '#f1f7fe', // Crisp light mode background
        },
        // Alias navy to storm for seamless backwards compatibility
        navy: {
          950: '#0d151e',
          900: '#17222d',
          800: '#22303e',
          700: '#384959',
          600: '#4f6479',
        },
        // Primary Electric/Sky Blue Accent (#88BDF2 / #BDDDFC)
        electric: {
          50:  '#f1f7fe',
          100: '#bdddfc', // Palette color #BDDDFC
          200: '#a5cef7',
          400: '#88bdf2', // Palette color #88BDF2
          500: '#60a5fa',
          600: '#3b82f6',
          700: '#2563eb',
        },
        // Logo Red & Warm Coral Accents (#E63946)
        fuel: {
          400: '#fb7185',
          500: '#e63946',
          600: '#be123c',
        },
        // Green success
        neon: {
          400: '#4ade80',
          500: '#22c55e',
          600: '#16a34a',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'monospace'],
      },
      boxShadow: {
        'glow-sky': '0 0 20px rgba(136, 189, 242, 0.25)',
        'glow-red': '0 0 20px rgba(230, 57, 70, 0.25)',
        'card': '0 4px 24px rgba(0,0,0,0.25)',
        'card-light': '0 4px 20px rgba(106, 137, 167, 0.12)',
      },
      animation: {
        'pulse-slow': 'pulse 3s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        'slide-up': 'slideUp 0.3s ease-out',
        'fade-in': 'fadeIn 0.2s ease-out',
      },
      keyframes: {
        slideUp: {
          '0%': { transform: 'translateY(10px)', opacity: '0' },
          '100%': { transform: 'translateY(0)', opacity: '1' },
        },
        fadeIn: {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
      },
    },
  },
  plugins: [
    require('@tailwindcss/forms'),
  ],
}
