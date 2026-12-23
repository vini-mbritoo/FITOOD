export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        paper: 'var(--bg-paper)',
        elevated: 'var(--bg-elevated)',
        well: 'var(--bg-well)',
        hairline: 'var(--border-hairline)',
        hero: 'var(--surface-hero)',
        'ink-hero': 'var(--ink-on-hero)',
        'ink-hero-muted': 'var(--ink-on-hero-muted)',
        ink: {
          DEFAULT: 'var(--ink-primary)',
          secondary: 'var(--ink-secondary)',
        },
        brand: {
          DEFAULT: 'var(--accent-primary)',
          hover: 'var(--accent-hover)',
          ink: 'var(--accent-ink)',
          tint: 'var(--accent-tint)',
        },
        macro: {
          carb: 'var(--macro-carb)',
          'carb-bar': 'var(--macro-carb-bar)',
          protein: 'var(--macro-protein)',
          fat: 'var(--macro-fat)',
          fiber: 'var(--macro-fiber)',
        },
        water: 'var(--water)',
        danger: {
          DEFAULT: 'var(--danger)',
          bg: 'var(--danger-bg)',
          soft: 'var(--danger-soft)',
        },
        warn: {
          bg: 'var(--warn-bg)',
          border: 'var(--warn-border)',
          text: 'var(--warn-text)',
        },
      },
      fontFamily: {
        serif: ['"Newsreader Variable"', '"Iowan Old Style"', '"Palatino Linotype"', 'Georgia', 'serif'],
        sans: ['"Plus Jakarta Sans Variable"', 'system-ui', '-apple-system', '"Segoe UI"', 'Roboto', 'sans-serif'],
        mono: ['"IBM Plex Mono"', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
      },
    },
  },
  plugins: [],
};
