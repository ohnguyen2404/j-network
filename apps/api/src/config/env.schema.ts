import { z } from 'zod';

/**
 * Every setting the server needs, in one place.
 *
 * BEST PRACTICE: check the settings when the server starts, and refuse to start if one is missing
 * or wrong. A mistake then shows up in seconds, during the deployment, and not hours later as a
 * strange error for the first user who needs that setting.
 *
 * BEST PRACTICE: required settings have no default. If we forgot NODE_ENV in production, a quiet
 * default of "development" could switch on tools that are not safe there.
 */
export const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']),

  // Environment variables are always text, so "3000" is converted to the number 3000 first.
  PORT: z.coerce.number().int().min(1).max(65535),

  // This one has a default because the default is the safe choice: only this computer can connect.
  // Inside a container it must be set to 0.0.0.0, or nothing outside the container gets in.
  HOST: z.string().min(1).default('127.0.0.1'),

  // The error message for a wrong URL doesn't repeat the value, because it contains the password.
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),

  // Where people open the web app. The links in our emails start with it.
  WEB_URL: z.url({ protocol: /^https?$/ }),

  // The mail server. "smtps" is encrypted from the start, "smtp" is not. This URL can contain a
  // password too.
  SMTP_URL: z.url({ protocol: /^smtps?$/ }),

  // The address that our emails come from.
  MAIL_FROM: z.email(),

  // How Google knows our app. The ID is public. The secret is like a password: it stays on the server.
  GOOGLE_CLIENT_ID: z.string().min(1),
  GOOGLE_CLIENT_SECRET: z.string().min(1),

  // Where Google sends people back to. Google accepts only addresses that we registered there, and
  // compares every character.
  GOOGLE_REDIRECT_URL: z.url({ protocol: /^https?$/ }),
});

/** The TypeScript type comes from the schema, so the check and the type can never disagree. */
export type Env = z.infer<typeof envSchema>;
