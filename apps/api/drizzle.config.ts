import { defineConfig } from 'drizzle-kit';

/**
 * Settings for the migration commands. drizzle-kit reads the .env file in this folder by itself.
 *
 * BEST PRACTICE: change the database only with migrations. A migration is a small SQL file, kept
 * in git, that changes the tables one step. Every database (yours, the test one, production) runs
 * the same files in the same order, so they all end up with the same tables. It is like git
 * commits, but for the shape of the database.
 *
 * BEST PRACTICE: run migrations with their own command, not when the server starts. If two copies
 * of the server started together, both would try to change the tables at the same moment.
 */
export default defineConfig({
  dialect: 'postgresql',
  schema: './src/database/schema.ts',
  out: './drizzle',
  dbCredentials: { url: process.env.DATABASE_URL ?? '' },
});
