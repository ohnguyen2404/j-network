import { sql } from 'drizzle-orm';
import {
  check,
  index,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';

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

    // The name says "hash", so nobody expects to find a real password here. It is empty for people
    // who signed up with Google and never chose a password.
    passwordHash: text('password_hash'),

    // Empty until the person opens the link we send. A time tells more than "yes" or "no", and costs
    // nothing extra. The column may be empty, so the older version of the app, which doesn't know
    // it, can still add users while a new version is being released.
    emailVerifiedAt: timestamp('email_verified_at', { withTimezone: true }),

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

/** The links we have sent by email that are still unused, for example to verify an address. */
export const oneTimeTokens = pgTable(
  'one_time_tokens',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    purpose: text({ enum: ['verify-email', 'reset-password'] }).notNull(),

    // A hash again, as for sessions: a lost backup must not contain links that work.
    tokenHash: text('token_hash').notNull().unique('one_time_tokens_token_hash_unique'),

    createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  },
  (table) => [
    // One row for each person and purpose. A new link replaces the row, so the old link stops
    // working and the table never fills up with old ones.
    primaryKey({ name: 'one_time_tokens_primary_key', columns: [table.userId, table.purpose] }),
  ],
);

/** Accounts at other companies that someone can log in with, such as a Google account. */
export const linkedAccounts = pgTable(
  'linked_accounts',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),

    // TRADE-OFF: only Google for now. The column is here already, because adding GitHub or Apple
    // later then needs no change of the table.
    provider: text({ enum: ['google'] }).notNull(),

    // BEST PRACTICE: recognize a Google account by its permanent ID, never by its email. People can
    // change their email, and a company can give the address of someone who left to a new person.
    // That new person would then get into the old account. Google never gives an ID out twice.
    providerAccountId: text('provider_account_id').notNull(),

    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    // One Google account opens exactly one J-Network account. Otherwise we couldn't know which one
    // to log in to. This is also the index for finding it at each login.
    primaryKey({
      name: 'linked_accounts_primary_key',
      columns: [table.provider, table.providerAccountId],
    }),

    // Each person links at most one Google account. The rule starts with the user's ID, so it also
    // works as the index for "all linked accounts of this user".
    unique('linked_accounts_user_id_provider_unique').on(table.userId, table.provider),
  ],
);
