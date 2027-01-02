import { defineConfig } from '@playwright/test';

import { TEST_DATABASE_URL } from '../api/test/test-database';

// Not the ports of "pnpm dev", so this test can run while you are developing.
const API_URL = 'http://127.0.0.1:3100';
const WEB_URL = 'http://localhost:4173';

/**
 * The browser test: a real browser, the built web app, the built API, PostgreSQL and Mailpit.
 *
 * BEST PRACTICE: have many small tests and only a few of these. This one finds mistakes that no other
 * test can see, such as a cookie that the browser refuses. But it is slow, and when it fails it only
 * says that something is wrong, not where.
 */
export default defineConfig({
  testDir: './e2e',
  testMatch: '**/*.e2e.ts',
  // Creates the test database if needed and runs the migrations. The API tests use the same file.
  globalSetup: '../api/test/global-setup.ts',
  // A test that someone left alone with test.only() must not hide the others on GitHub.
  forbidOnly: Boolean(process.env.CI),
  reporter: 'list',
  timeout: 30_000,
  use: {
    baseURL: WEB_URL,
    // TRADE-OFF: use the Google Chrome that is already on your computer and on GitHub's. Nothing has
    // to be downloaded, but its version changes by itself. A larger project installs the browsers
    // of Playwright, which have a fixed version, and also tests Firefox and Safari.
    channel: 'chrome',
    screenshot: 'only-on-failure',
  },
  // Playwright starts both servers, waits until they answer, and stops them at the end.
  webServer: [
    {
      command: 'node dist/main.js',
      cwd: '../api',
      url: `${API_URL}/api/health/live`,
      // These win over the values in apps/api/.env, so your development database stays untouched.
      env: {
        NODE_ENV: 'test',
        HOST: '127.0.0.1',
        PORT: '3100',
        DATABASE_URL: TEST_DATABASE_URL,
        WEB_URL,
        SMTP_URL: 'smtp://127.0.0.1:1025',
        MAIL_FROM: 'no-reply@j-network.test',
        GOOGLE_CLIENT_ID: 'not-used',
        GOOGLE_CLIENT_SECRET: 'not-used',
        GOOGLE_REDIRECT_URL: `${WEB_URL}/api/auth/google/callback`,
      },
    },
    {
      command: 'vite preview --port 4173 --strictPort',
      url: WEB_URL,
      env: { API_URL },
    },
  ],
});
