/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: 'class',
  content: [
    './src/app/**/*.{js,ts,jsx,tsx}',
    './src/components/**/*.{js,ts,jsx,tsx}',
  ],
  theme: {
    extend: {
      colors: {
        pk: {
          emerald: {
            dark: '#0d9488',
            DEFAULT: '#10b981',
            light: '#34d399',
          },
          amber: '#f59e0b',
          neutral: {
            100: '#f8fafc',
            200: '#e2e8f0',
            700: '#334155',
            900: '#0f172a',
          },
          primary: {
            DEFAULT: 'var(--pk-primary)',
            foreground: 'var(--pk-primary-foreground)',
          },
          background: 'var(--pk-background)',
          surface: {
            DEFAULT: 'var(--pk-surface)',
            secondary: 'var(--pk-surface-secondary)',
          },
          border: 'var(--pk-border)',
          text: 'var(--pk-text)',
          muted: 'var(--pk-muted)',
        },
        // Direct aliases for login page etc
        'emerald-dark': '#0d9488',
        'emerald-light': '#34d399',
      },
      borderRadius: {
        sm: '0.125rem',
        md: '0.25rem',
        lg: '0.5rem',
        xl: '0.75rem',
        '2xl': '1rem',
      },
    },
  },
  plugins: [],
}
