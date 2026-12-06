import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: process.env.VITE_BASE_PATH || './',
  plugins: [react()],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules')) {
            if (id.includes('lucide-react')) return 'vendor-icons';
            if (id.includes('d3-') || id.includes('victory-vendor')) return 'vendor-d3';
            if (id.includes('recharts')) return 'vendor-recharts';
            if (id.includes('react-dom') || id.includes('react/')) return 'vendor-react';
            if (id.includes('pdfjs-dist')) return 'lazy-pdfjs';
            if (id.includes('mammoth')) return 'lazy-mammoth';
            if (id.includes('xlsx')) return 'lazy-xlsx';
            if (id.includes('tesseract.js')) return 'lazy-ocr';
          }
        },
      },
    },
  },
});
