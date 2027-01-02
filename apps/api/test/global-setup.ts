import { fileURLToPath } from 'node:url';

import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Client } from 'pg';

import { TEST_DATABASE_URL } from './test-database.js';

// A full path, because the browser test of the web app runs this file from another folder.
const migrationsFolder = fileURLToPath(new URL('../drizzle', import.meta.url));

/** Runs once before all API tests: creates the test database if needed and updates its tables. */
export default async function setup(): Promise<void> {
  const url = new URL(TEST_DATABASE_URL);
  const databaseName = url.pathname.slice(1);

  // BEST PRACTICE: a safety check before anything that can destroy data. If someone sets the
  // address of a real database by mistake, the tests stop here.
  if (!/^\w+_test$/.test(databaseName)) {
    throw new Error(`The test database name must end in "_test", but it is "${databaseName}"`);
  }

  await createDatabaseIfMissing(url, databaseName);

  // BEST PRACTICE: build the test tables with the real migrations. A broken migration then fails
  // here, in a test, and not during a deployment.
  const db = drizzle(TEST_DATABASE_URL);
  try {
    await migrate(db, { migrationsFolder });
  } finally {
    await db.$client.end();
  }
}

async function createDatabaseIfMissing(url: URL, databaseName: string): Promise<void> {
  // To create a database we must be connected to another one. "postgres" always exists.
  const adminUrl = new URL(url);
  adminUrl.pathname = '/postgres';
  const client = new Client({ connectionString: adminUrl.href });

  try {
    await client.connect();
  } catch (error) {
    throw new Error('PostgreSQL does not answer. Start it with "pnpm services:up".', {
      cause: error,
    });
  }

  try {
    const found = await client.query('select 1 from pg_database where datname = $1', [
      databaseName,
    ]);
    if (found.rowCount === 0) {
      // A database name can't be sent as a $1 value. It is safe to put it in the text here,
      // because the check above allows only letters, digits and "_".
      await client.query(`create database "${databaseName}"`);
    }
  } finally {
    await client.end();
  }
}
