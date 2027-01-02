import { useLocation } from 'react-router';

/**
 * Reads the secret from an address such as "/verify-email#token=...", which comes from our email.
 * The part after "#" stays in the browser. It reaches the server only when we send it in a request.
 */
export function useLinkToken(): string | null {
  return new URLSearchParams(useLocation().hash.slice(1)).get('token');
}

export const INCOMPLETE_LINK =
  'This link is not complete. Please open it from the email again, or copy all of it.';
