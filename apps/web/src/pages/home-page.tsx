import { Link } from 'react-router';

import { useAccount } from '@/account/session';
import { VerifyEmailReminder } from '@/account/verify-email-reminder';
import { Button } from '@/components/ui/button';

export function HomePage() {
  const account = useAccount();

  return (
    <>
      <title>J-Network</title>
      {account && !account.emailVerified && <VerifyEmailReminder email={account.email} />}
      <h1 className="text-2xl font-semibold">
        {account ? `Hello, ${account.name}` : 'Welcome to J-Network'}
      </h1>
      <p className="mt-2 text-muted-foreground">
        {account
          ? 'Posts from you and your friends will appear here.'
          : 'A place to share news with your friends.'}
      </p>
      {!account && (
        <Button asChild size="lg" className="mt-6">
          <Link to="/sign-up">Create an account</Link>
        </Button>
      )}
    </>
  );
}
