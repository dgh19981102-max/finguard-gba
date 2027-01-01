/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        // 溫潤自然「松翠墨綠」私行主色（保留語義鍵名以無縫兼容全站組件）
        navy: {
          950: '#102A24',
          900: '#163B33',
          800: '#1F5146',
          700: '#2A6B5C',
        },
        gold: {
          400: '#DFBE70',
          500: '#C4963B',
          600: '#9F7624',
        },
        sand: {
          50: '#FBFBF8',
          100: '#F7F6F1',
          200: '#ECE9DF',
          300: '#DDD8C8',
        },
      },
      fontFamily: {
        sans: ['"PingFang HK"', '"Noto Sans TC"', '"Microsoft YaHei UI"', '"Inter"', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['"JetBrains Mono"', '"SFMono-Regular"', 'ui-monospace', 'monospace'],
      },
      boxShadow: {
        soft: '0 2px 10px rgba(20, 58, 50, 0.04), 0 1px 2px rgba(20, 58, 50, 0.03)',
        lift: '0 10px 28px -8px rgba(20, 58, 50, 0.10), 0 2px 6px rgba(20, 58, 50, 0.04)',
      },
    },
  },
  plugins: [],
};
