import { defineConfig } from 'vitest/config';

const apiProxy = { '/api': 'http://localhost:8787' };

export default defineConfig(({ mode }) => ({
  // Đường dẫn tương đối: bundle chạy được ở bất kỳ thư mục/CDN nào.
  base: './',
  server: { host: true, proxy: apiProxy },
  preview: { proxy: apiProxy },
  build: {
    target: 'es2022',
    outDir: mode === 'demo' ? 'dist-demo' : 'dist',
    chunkSizeWarningLimit: 700,
    rolldownOptions: {
      output: {
        // Tên cố định để website MAYBI nhúng một lần; các chunk con có hash và cache dài hạn.
        entryFileNames: 'santa-run.js',
        chunkFileNames: 'assets/[name]-[hash].js',
        assetFileNames: (a) => (a.names?.some((n) => n === 'index.css' || n === 'style.css') ? 'santa-run.css' : 'assets/[name]-[hash][extname]'),
      },
    },
  },
  test: { include: ['tests/**/*.test.ts'], environment: 'node' },
}));
