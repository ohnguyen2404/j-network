import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // Lets imports start with "@/", as tsconfig.json describes.
  resolve: { tsconfigPaths: true },
  server: {
    // The emails and the API's settings contain this port. If it is taken, stop with an error
    // instead of quietly using the next one, where their links would not work.
    port: 5173,
    strictPort: true,
  },
  test: {
    include: ['src/**/*.spec.{ts,tsx}'],
    // These tests run in Node.js, and jsdom plays the part of the browser. That is fast, but it
    // draws nothing, so it can't tell whether a page looks right.
    environment: 'jsdom',
    setupFiles: './test/set-up.ts',
  },
});
