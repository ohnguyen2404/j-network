import { z } from 'zod';

/**
 * BEST PRACTICE: bring the email into one form before using it. People type "An@Example.com " on
 * a phone and "an@example.com" on a laptop, and must reach the same account both times.
 */
export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .meta({ example: 'an@example.com' }) // filled in on the documentation page
  .pipe(z.email().max(254)); // the longest address that email allows

/**
 * BEST PRACTICE: ask for a long password, not for "one capital letter, one digit and one symbol".
 * Such rules lead to "Password1!", which is easy to guess. Four random words are long, strong and
 * easy to remember. The American standards institute NIST asks for at least 15 characters when
 * the password is the only protection: https://pages.nist.gov/800-63-4/sp800-63b.html
 *
 * The highest length matters too: hashing a text of many megabytes would keep the server busy.
 *
 * TRADE-OFF: a larger app also refuses passwords that are known from stolen lists, for example
 * with the free service "Have I Been Pwned".
 */
const newPasswordSchema = z.string().min(15).max(128).meta({ example: 'four random words here' });

// Control characters are invisible, and PostgreSQL can't save one of them (the zero character).
export const nameSchema = z
  .string()
  .trim()
  .min(1)
  .max(100)
  .regex(/^\P{Cc}*$/u, 'Must not contain control characters')
  .meta({ example: 'An' });

export const signUpSchema = z.object({
  email: emailSchema,
  password: newPasswordSchema,
  name: nameSchema,
});

export type SignUp = z.infer<typeof signUpSchema>;

/**
 * A password that someone already has. It doesn't repeat the rules for new passwords. If we make them
 * stricter one day, people with an older password must still be able to log in.
 */
export const currentPasswordSchema = z
  .string()
  .min(1)
  .max(128)
  .meta({ example: 'four random words here' });

export const loginSchema = z.object({ email: emailSchema, password: currentPasswordSchema });

export type Login = z.infer<typeof loginSchema>;

/**
 * The current password is missing when the account has none yet. Whether it may be missing depends on
 * the account, so PasswordsService decides that and not this schema.
 */
export const changePasswordSchema = z.object({
  currentPassword: currentPasswordSchema.optional(),
  newPassword: newPasswordSchema,
});

export type ChangePassword = z.infer<typeof changePasswordSchema>;

/** The ways in which someone can log in. The settings page shows them. */
export const loginMethodsSchema = z.object({ password: z.boolean(), google: z.boolean() });

export type LoginMethods = z.infer<typeof loginMethodsSchema>;

/** The token from a link in one of our emails. */
const linkTokenSchema = z.string().min(1).max(100);

export const verifyEmailSchema = z.object({ token: linkTokenSchema });

export type VerifyEmail = z.infer<typeof verifyEmailSchema>;

export const forgotPasswordSchema = z.object({ email: emailSchema });

export type ForgotPassword = z.infer<typeof forgotPasswordSchema>;

export const resetPasswordSchema = z.object({
  token: linkTokenSchema,
  password: newPasswordSchema,
});

export type ResetPassword = z.infer<typeof resetPasswordSchema>;
