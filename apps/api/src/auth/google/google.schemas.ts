import { z } from 'zod';

import { currentPasswordSchema } from '../auth.schemas.js';

/** The password is asked again, for linking and for unlinking. See PasswordsService.confirm(). */
export const confirmPasswordSchema = z.object({ password: currentPasswordSchema });

export type ConfirmPassword = z.infer<typeof confirmPasswordSchema>;

export const googleUrlSchema = z.object({ url: z.url() });

export type GoogleUrl = z.infer<typeof googleUrlSchema>;
