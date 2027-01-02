import type { Account } from '@j-network/api';

import { useLogOut } from '@/account/session';
import { Button } from '@/components/ui/button';

/** The right side of the header, for someone who is logged in. */
export function AccountMenu({ account }: { account: Account }) {
  const logOut = useLogOut();

  return (
    <div className="flex min-w-0 items-center gap-3">
      <span className="truncate text-sm font-medium">{account.name}</span>
      <Button variant="outline" disabled={logOut.isPending} onClick={() => logOut.mutate()}>
        {logOut.isError ? 'Log out failed. Try again' : 'Log out'}
      </Button>
    </div>
  );
}
