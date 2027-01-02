import type { Account } from '@j-network/api';
import { Link } from 'react-router';

import { useLogOut } from '@/account/session';
import { Button } from '@/components/ui/button';

/** The right side of the header, for someone who is logged in. */
export function AccountMenu({ account }: { account: Account }) {
  const logOut = useLogOut();

  return (
    <div className="flex min-w-0 items-center gap-3">
      <Link
        to={`/profiles/${account.id}`}
        className="truncate text-sm font-medium underline-offset-4 hover:underline"
      >
        {account.name}
      </Link>
      <Button asChild variant="ghost">
        <Link to="/settings">Settings</Link>
      </Button>
      <Button variant="outline" disabled={logOut.isPending} onClick={() => logOut.mutate()}>
        {logOut.isError ? 'Log out failed. Try again' : 'Log out'}
      </Button>
    </div>
  );
}
