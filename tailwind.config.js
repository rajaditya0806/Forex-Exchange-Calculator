/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        // Bright editorial palette
        cream: '#FFF8EC',
        paper: '#FFFBF1',
        ink: '#0B1B14',
        'ink-soft': '#1F2A23',
        'ink-muted': '#5A6A60',

        // Bright accents
        lime: '#C8F25C',
        'lime-deep': '#A6D937',
        coral: '#FF6B5C',
        'coral-deep': '#E8493B',
        marigold: '#FFB627',
        sky: '#7CD0FF',
        mint: '#BFF0D0',
        lilac: '#E8D8FF',

        // Surfaces
        sand: '#F3E9D2',
        'sand-deep': '#E6D6B3',
        charcoal: '#14201A',
      },
      fontFamily: {
        display: ['Fraunces', 'serif'],
        sans: ['Inter', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'monospace'],
      },
      fontSize: {
        'display-xl': ['clamp(3.5rem, 8vw, 7rem)', { lineHeight: '0.95', letterSpacing: '-0.03em', fontWeight: '700' }],
        'display-lg': ['clamp(2.5rem, 5vw, 4.5rem)', { lineHeight: '1.0', letterSpacing: '-0.02em', fontWeight: '700' }],
        'display-md': ['clamp(2rem, 4vw, 3rem)', { lineHeight: '1.05', letterSpacing: '-0.02em', fontWeight: '600' }],
      },
      boxShadow: {
        'editorial': '0 1px 0 rgba(11,27,20,0.04), 0 12px 32px -8px rgba(11,27,20,0.12)',
        'card-hover': '0 4px 0 rgba(11,27,20,0.06), 0 24px 48px -12px rgba(11,27,20,0.22)',
        'inset-soft': 'inset 0 2px 4px rgba(11,27,20,0.06)',
        'stamp': '0 2px 0 rgba(11,27,20,0.08)',
      },
      borderRadius: {
        '4xl': ['2rem'],
        '5xl': ['2.5rem'],
      },
      keyframes: {
        'fade-up': {
          '0%': { opacity: '0', transform: 'translateY(16px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        'scale-in': {
          '0%': { opacity: '0', transform: 'scale(0.96)' },
          '100%': { opacity: '1', transform: 'scale(1)' },
        },
        'ticker': {
          '0%': { transform: 'translateX(0)' },
          '100%': { transform: 'translateX(-50%)' },
        },
        'pulse-soft': {
          '0%, 100%': { opacity: '1' },
          '50%': { opacity: '0.6' },
        },
        'count': {
          '0%': { opacity: '0', transform: 'translateY(8px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
      },
      animation: {
        'fade-up': 'fade-up 0.7s cubic-bezier(0.16, 1, 0.3, 1) both',
        'scale-in': 'scale-in 0.5s cubic-bezier(0.16, 1, 0.3, 1) both',
        'ticker': 'ticker 40s linear infinite',
        'pulse-soft': 'pulse-soft 2s ease-in-out infinite',
        'count': 'count 0.4s ease-out both',
      },
    },
  },
  plugins: [],
};
