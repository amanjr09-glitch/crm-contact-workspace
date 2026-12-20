import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    // "@/..." means "client/src/...". shadcn/ui components import each other this way.
    alias: { '@': path.resolve(import.meta.dirname, './src') },
  },
  server: {
    // In development the browser calls /api on the Vite server, which forwards to the backend.
    proxy: { '/api': 'http://localhost:4000' },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
  },
});
