import type { Config } from 'tailwindcss'

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          navy: '#102A43',
          navyLight: '#1a3a5c',
          blue: '#2563EB',
          blueLight: '#EAF2FF',
          bg: '#F5F7FA',
        },
        ink: '#1E293B',
        success: '#16A34A',
        danger: '#DC2626',
      },
      fontFamily: { sans: ['Inter', 'system-ui', 'sans-serif'] },
      boxShadow: {
        card: '0 1px 2px rgba(16,42,67,0.04), 0 4px 12px rgba(16,42,67,0.03)',
      },
      borderRadius: { xl: '14px' },
    },
  },
  plugins: [],
} satisfies Config
