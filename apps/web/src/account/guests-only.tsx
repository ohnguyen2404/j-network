import { Navigate, Outlet } from 'react-router';

import { useAccount } from './session';

/** For pages such as login. They send someone who is logged in, or has just logged in, onwards. */
export function GuestsOnly() {
  return useAccount() ? <Navigate to="/" replace /> : <Outlet />;
}
