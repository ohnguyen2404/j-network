import { z } from 'zod';

/**
 * The shape of every error the API sends.
 *
 * BEST PRACTICE: one error shape for the whole API. The web app then needs one function to read
 * errors, and not a special case for each endpoint.
 */
export const apiErrorSchema = z.object({
  /** The HTTP status, repeated here so that it is also visible in a saved response. */
  statusCode: z.number().int(),

  /**
   * BEST PRACTICE: give programs a fixed code and people a message. The web app checks
   * code === "VALIDATION_FAILED". If it compared the message, fixing a typo would break it.
   */
  code: z.string(),
  message: z.string(),

  /** One entry for each wrong field, so a form can show the message beside the right input. */
  details: z.array(z.object({ field: z.string(), message: z.string() })),

  /** The same ID is on every log line of this request. Ask a user for it when they report a bug. */
  requestId: z.string(),
});

export type ApiError = z.infer<typeof apiErrorSchema>;
export type ApiErrorDetail = ApiError['details'][number];
