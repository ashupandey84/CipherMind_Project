export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        graphite: { DEFAULT: '#101820', sidebar: '#111B23', secondary: '#18252D', card: '#1B2932', hover: '#23343C', border: '#2A3A40' },
        emerald: { DEFAULT: '#10B981', soft: '#34D399', surface: '#12352D' },
        ink: { DEFAULT: '#F1F5F2', muted: '#94A3A8' },
        status: { success: '#22C55E', warning: '#F59E0B', danger: '#EF4444' },
      },
    },
  },
  plugins: [],
};
