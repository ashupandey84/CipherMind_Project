export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        graphite: { DEFAULT: '#E8DCC8', sidebar: '#E8DCC8', secondary: '#E2D3BC', card: '#F0E6D6', hover: '#E2D3BC', border: '#D2C2AA' },
        emerald: { DEFAULT: '#10B981', soft: '#34D399', surface: '#E5F0E8' },
        ink: { DEFAULT: '#252B2A', muted: '#68716B' },
        status: { success: '#22C55E', warning: '#F59E0B', danger: '#EF4444' },
      },
    },
  },
  plugins: [],
};
