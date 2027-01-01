import { z } from 'zod';

/**
 * What people see about their own account. The email is private, so other people get a different,
 * smaller shape (the profile, in a later pull request).
 */
export const accountSchema = z.object({
  id: z.uuid(),
  email: z.string(),
  name: z.string(),

  /** People can log in before they verify their address. The web app reminds them until they do. */
  emailVerified: z.boolean(),
});

export type Account = z.infer<typeof accountSchema>;
