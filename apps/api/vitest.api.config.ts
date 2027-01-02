import { defineConfig } from 'vitest/config';

import { TEST_DATABASE_URL } from './test/test-database.js';

/**
 * API tests: they send real HTTP requests to the whole application and use a real database.
 *
 * BEST PRACTICE: keep them apart from the unit tests. Unit tests need nothing and finish at once,
 * so you can run them all the time. API tests are slower and need the services from
 * compose.yaml (PostgreSQL and Mailpit) to be running.
 */
export default defineConfig({
  test: {
    include: ['test/**/*.api-spec.ts'],
    globalSetup: './test/global-setup.ts',
    // BEST PRACTICE: tests set their own environment. They give the same result on every computer,
    // whatever is in the .env file there.
    env: {
      NODE_ENV: 'test',
      PORT: '3000',
      DATABASE_URL: TEST_DATABASE_URL,
      WEB_URL: 'https://j-network.test',
      SMTP_URL: 'smtp://127.0.0.1:1025',
      MAIL_FROM: 'no-reply@j-network.test',
      GOOGLE_CLIENT_ID: 'test-client-id',
      GOOGLE_CLIENT_SECRET: 'test-client-secret',
      GOOGLE_REDIRECT_URL: 'https://j-network.test/api/auth/google/callback',
    },
    // TRADE-OFF: the test files run one after another, because they share one database and could
    // delete each other's data. A larger app gives each worker its own database and runs in parallel.
    fileParallelism: false,
  },
});
