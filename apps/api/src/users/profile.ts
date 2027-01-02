import { z } from 'zod';

/**
 * What everyone who is logged in can see about a person.
 *
 * BEST PRACTICE: list what is public, and don't remove what is private. If we took the whole account
 * and deleted the email from it, the next private field that someone adds would be visible to
 * everyone until a person noticed. With a list, a new field stays hidden until we add it here.
 */
export const profileSchema = z.object({
  id: z.uuid(),
  name: z.string(),
});

export type Profile = z.infer<typeof profileSchema>;
