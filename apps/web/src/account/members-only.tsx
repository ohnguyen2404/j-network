import { Navigate, Outlet, useLocation } from 'react-router';

import { useAccount } from './session';

/**
 * For pages that need an account. Visitors log in first, and then arrive where they wanted to go.
 *
 * BEST PRACTICE: treat this as politeness, not as protection. All code of the web app is public and
 * anyone can change it in their own browser. What keeps the data safe is the API, which checks the
 * session of every request.
 */
export function MembersOnly() {
  const account = useAccount();
  const { pathname } = useLocation();

  // BEST PRACTICE: keep the way back in the browser's memory, not in the address ("?next=..."). With
  // an address, a stranger could send you to our real login page and from there to their website.
  return account ? <Outlet /> : <Navigate to="/login" replace state={{ from: pathname }} />;
}
