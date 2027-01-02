import { useAccount } from '@/account/session';

export function HomePage() {
  const account = useAccount();

  return (
    <>
      <title>J-Network</title>
      <h1 className="text-2xl font-semibold">
        {account ? `Hello, ${account.name}` : 'Welcome to J-Network'}
      </h1>
      <p className="mt-2 text-muted-foreground">
        {account
          ? 'Posts from you and your friends will appear here.'
          : 'A place to share news with your friends.'}
      </p>
    </>
  );
}
