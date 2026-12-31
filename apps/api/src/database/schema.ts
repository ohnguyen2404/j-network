import { sql } from 'drizzle-orm';
import { check, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';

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
