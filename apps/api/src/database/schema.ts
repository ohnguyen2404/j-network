import { sql } from 'drizzle-orm';
import { check, index, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';

/**
 * The database tables, written in TypeScript.
 *
 * After a change here, run "pnpm db:generate" to write the migration and read the SQL it made.
 * Then run "pnpm db:migrate" to apply it.
 */

/** Everyone who has an account. */
export const users = pgTable(
  'users',
  {
    // BEST PRACTICE: use IDs that can't be guessed. With 1, 2, 3 anyone could count our users, or
    // try the next number in an address. Version 7 of UUID starts with the time, so new rows go
    // to the end of the index, which keeps adding rows fast.
    id: uuid()
      .primaryKey()
      .default(sql`uuidv7()`),

    // BEST PRACTICE: let the database refuse a second account with the same email. A check in our
    // code alone is not enough: two sign-ups at the same moment would both see "not used yet".
    email: text().notNull().unique('users_email_unique'),

    name: text().notNull(),

    // The name says "hash", so nobody expects to find a real password here.
    passwordHash: text('password_hash').notNull(),

    // BEST PRACTICE: store moments with their time zone. PostgreSQL then keeps one exact point in
    // time, whatever time zone the server or the visitor is in.
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    // To the database, "An@example.com" and "an@example.com" are different texts, so one person
    // could get two accounts. This rule makes sure that only the lowercase form is ever saved.
    check('users_email_lowercase', sql`${table.email} = lower(${table.email})`),
  ],
);

/** One row for each browser where someone is logged in. */
export const sessions = pgTable(
  'sessions',
  {
    // A hash of the session key, never the key itself. The reason is in sessions.service.ts.
    tokenHash: text('token_hash').primaryKey(),

    // BEST PRACTICE: say what happens to a row when the row it belongs to is deleted. With
    // "cascade", deleting a user also deletes their sessions, so nobody stays logged in to an
    // account that is gone.
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),

    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  },
  (table) => [
    // BEST PRACTICE: add an index to a column that points to another table. PostgreSQL doesn't do
    // it by itself, and "all sessions of this user" would have to read the whole table.
    index('sessions_user_id_index').on(table.userId),
  ],
);
