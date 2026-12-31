import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Unit tests sit beside the file they test, so it is easy to see what has a test.
    include: ['src/**/*.spec.ts'],
  },
});
