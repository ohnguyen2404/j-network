import { useQuery } from '@tanstack/react-query';
import { Link, Outlet } from 'react-router';

import { accountQuery } from '@/account/session';
import { FailureMessage } from '@/components/failure-message';
import { Button } from '@/components/ui/button';

import { AccountMenu } from './account-menu';

/** What every page has around it. The page itself appears at <Outlet />. */
export function Layout() {
  const account = useQuery(accountQuery);

  return (
    <div className="min-h-dvh bg-muted/40">
      <header className="border-b bg-background">
        <div className="mx-auto flex h-14 max-w-3xl items-center justify-between gap-4 px-4">
          <Link to="/" className="text-lg font-semibold text-primary">
            J-Network
          </Link>
          {account.data && <AccountMenu account={account.data} />}
          {account.data === null && (
            <Button asChild variant="outline">
              <Link to="/login">Log in</Link>
            </Button>
          )}
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-4 py-8">
        {/* The pages wait for the answer. Otherwise someone who is logged in would see the page for
            visitors first, for a moment. */}
        {account.data !== undefined && <Outlet />}
        {account.data === undefined && account.isError && (
          <div className="space-y-4">
            <FailureMessage error={account.error} />
            <Button onClick={() => void account.refetch()}>Try again</Button>
          </div>
        )}
      </main>
    </div>
  );
}
