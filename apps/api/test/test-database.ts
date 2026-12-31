/**
 * The database for the API tests. GitHub Actions can set another address with TEST_DATABASE_URL.
 *
 * BEST PRACTICE: tests have their own database. They delete and change data freely, and must
 * never touch the data you use while developing.
 */
export const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ??
  'postgresql://j_network:local_password@127.0.0.1:5433/j_network_test';
