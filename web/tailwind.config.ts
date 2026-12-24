import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: '#12202e',
        paper: '#f6f1e8',
        card: '#fffdf8',
        line: '#e4d9c8',
        navy: '#16324f',
        tide: '#1f6f6a',
      },
      fontFamily: {
        sans: ['"Source Sans 3"', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        serif: ['"Fraunces"', 'ui-serif', 'Georgia', 'serif'],
      },
      boxShadow: {
        card: '0 10px 30px rgba(18, 32, 46, 0.08)',
      },
    },
  },
  plugins: [],
};

export default config;
