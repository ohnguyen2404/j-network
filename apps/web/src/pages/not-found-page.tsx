import { Link } from 'react-router';

import { Button } from '@/components/ui/button';

export function NotFoundPage() {
  return (
    <>
      <title>Page not found · J-Network</title>
      <h1 className="text-2xl font-semibold">This page does not exist</h1>
      <p className="mt-2 mb-6 text-muted-foreground">
        The link may be old or have a typing mistake.
      </p>
      <Button asChild>
        <Link to="/">Go to the home page</Link>
      </Button>
    </>
  );
}
