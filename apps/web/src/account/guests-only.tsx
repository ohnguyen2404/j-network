import { Navigate, Outlet, useLocation } from 'react-router';

import { useAccount } from './session';

/** For pages such as login. They send someone who is logged in, or has just logged in, onwards. */
export function GuestsOnly() {
  const account = useAccount();
  const state: { from?: string } | null = useLocation().state; // set by MembersOnly

  return account ? <Navigate to={state?.from ?? '/'} replace /> : <Outlet />;
}
