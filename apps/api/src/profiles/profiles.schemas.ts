import { z } from 'zod';

import { nameSchema } from '../auth/auth.schemas.js';

/**
 * The part ":id" of an address such as /api/profiles/0199....
 *
 * BEST PRACTICE: check the values in the address too, not only the body. PostgreSQL fails when it
 * gets a text that is not a UUID, and the caller would see "500, our mistake" for a wrong link.
 */
export const profileAddressSchema = z.object({
  // One ID can be written in capital or small letters. We use the form that the database returns,
  // so that comparing two IDs works.
  id: z.uuid().toLowerCase(),
});

export type ProfileAddress = z.infer<typeof profileAddressSchema>;

/** What people can change on their profile. The name follows the same rules as at sign-up. */
export const editProfileSchema = z.object({ name: nameSchema });

export type EditProfile = z.infer<typeof editProfileSchema>;
