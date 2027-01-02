import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

/**
 * BEST PRACTICE: give the web app and the API one address, also while developing. The browser talks
 * only to http://localhost:5173, and Vite passes everything under /api on to the API. In production,
 * Caddy does the same. The login cookie then simply works, and the API never has to allow requests
 * from another address (CORS), where a setting that is too open lets other websites in.
 */
const proxy = { '/api': process.env.API_URL ?? 'http://127.0.0.1:3000' };

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // Lets imports start with "@/", as tsconfig.json describes.
  resolve: { tsconfigPaths: true },
  server: {
    // The emails and the API's settings contain this port. If it is taken, stop with an error
    // instead of quietly using the next one, where their links would not work.
    port: 5173,
    strictPort: true,
    proxy,
  },
  // "vite preview" serves the built files, as the browser test needs them.
  preview: { proxy },
  test: {
    include: ['src/**/*.spec.{ts,tsx}'],
    // These tests run in Node.js, and jsdom plays the part of the browser. That is fast, but it
    // draws nothing, so e2e/ has one test in a real browser too.
    environment: 'jsdom',
    setupFiles: './test/set-up.ts',
  },
});
