/**
 * The shapes that the web app and the API exchange. The web app imports them from "@j-network/api".
 *
 * BEST PRACTICE: describe each shape once. These types come from the same Zod schemas that check the
 * requests. If someone renames a field here, the type check of the web app fails in the same pull
 * request, and not in the browser of a user.
 *
 * Only types are exported, and types disappear when the code is built. So no server code can end up
 * in the files that every visitor downloads.
 */
export type { LoginMethods, SignUp, Login, ChangePassword } from './auth/auth.schemas.js';
export type { GoogleUrl } from './auth/google/google.schemas.js';
export type { ApiError, ApiErrorDetail } from './errors/api-error.js';
export type { EditProfile } from './profiles/profiles.schemas.js';
export type { Account } from './users/account.js';
export type { Profile } from './users/profile.js';
