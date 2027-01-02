import { useSearchParams } from 'react-router';

import { FailureMessage } from '@/components/failure-message';

/**
 * The server sends people back from Google with "?error=CODE" when something went wrong.
 *
 * BEST PRACTICE: show only texts from this list, never text from the address. Anyone can write an
 * address. A link to our real website could otherwise say "Your account is locked, call this number".
 */
const messages = new Map([
  ['GOOGLE_SIGN_IN_CANCELLED', 'You cancelled signing in with Google.'],
  ['GOOGLE_EMAIL_NOT_VERIFIED', 'Please verify your email address at Google first.'],
  [
    'EMAIL_ALREADY_USED',
    'Your email already has an account here. Log in with your password. You can then link Google in the settings.',
  ],
  ['GOOGLE_ALREADY_LINKED', 'Your account already has a linked Google account. Unlink it first.'],
  [
    'GOOGLE_ACCOUNT_USED_BY_SOMEONE_ELSE',
    'This Google account belongs to another J-Network account.',
  ],
  ['TOO_MANY_REQUESTS', 'Too many tries. Please wait a few minutes and try again.'],
]);

export function GoogleFailure() {
  const [parameters] = useSearchParams();
  const code = parameters.get('error');
  if (code === null) {
    return null;
  }
  const message = messages.get(code) ?? 'Signing in with Google did not work. Please try again.';
  return <FailureMessage error={new Error(message)} />;
}
