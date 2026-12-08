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
        // Explicit User Palette ("Warm Coastal Horizon")
        coastal: {
          peach: '#F4BAA3',
          cream: '#F4F0E2',
          sky:   '#A6C8E2',
          blue:  '#619DC6',
        },
        // Primary Foundation Neutrals & Sky Blues (tuned for Dark & Light modes)
        storm: {
          950: '#0F1A24', // Deep coastal midnight background (dark mode)
          900: '#152432', // Sidebar / TopBar surface (dark mode)
          800: '#1B2E3F', // Card surface (dark mode)
          700: '#2A4359', // Borders & elevated surfaces (dark mode)
          600: '#3D6483', // Muted ocean slate
          500: '#619DC6', // User Palette #619DC6 (Primary Cerulean Blue)
          400: '#A6C8E2', // User Palette #A6C8E2 (Powder Sky Blue)
          300: '#BDD8ED',
          200: '#D9E8F4',
          100: '#EAE3CE', // Warm cream surface tint
          50:  '#F4F0E2', // User Palette #F4F0E2 (Warm Cream Light Canvas)
        },
        // Alias navy to storm for seamless backwards compatibility
        navy: {
          950: '#0F1A24',
          900: '#152432',
          800: '#1B2E3F',
          700: '#2A4359',
          600: '#3D6483',
        },
        // Primary Coastal Cerulean & Sky Accents (#619DC6 / #A6C8E2)
        electric: {
          50:  '#F4F0E2',
          100: '#D9E8F4',
          200: '#A6C8E2', // User Palette #A6C8E2
          300: '#8AB8DA',
          400: '#76AFD6',
          500: '#619DC6', // User Palette #619DC6
          600: '#4F89B2',
          700: '#3B6F94',
        },
        // Warm Peach / Coral Highlight (#F4BAA3)
        peach: {
          100: '#FDF0EB',
          200: '#F9D6C8',
          300: '#F4BAA3', // User Palette #F4BAA3
          400: '#EC9D7E',
          500: '#E07F5B',
        },
        // Danger / Fuel Red
        fuel: {
          400: '#F4BAA3',
          500: '#E05A47',
          600: '#C44230',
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
        'glow-sky': '0 0 18px rgba(97, 157, 198, 0.25)',
        'glow-peach': '0 0 18px rgba(244, 186, 163, 0.25)',
        'card': '0 2px 12px rgba(15, 26, 36, 0.22)',
        'card-light': '0 2px 12px rgba(97, 157, 198, 0.14)',
      },
      animation: {
        'pulse-slow': 'pulse 3s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        'slide-up': 'slideUp 0.2s ease-out',
        'fade-in': 'fadeIn 0.15s ease-out',
      },
      keyframes: {
        slideUp: {
          '0%': { transform: 'translateY(8px)', opacity: '0' },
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
