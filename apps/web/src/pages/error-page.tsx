import { Button } from '@/components/ui/button';

/** Takes the place of the whole app when a component fails. Without it, the page would go blank. */
export function ErrorPage() {
  return (
    <main className="mx-auto max-w-3xl px-4 py-16">
      <title>Something went wrong · J-Network</title>
      <h1 className="text-2xl font-semibold">Something went wrong</h1>
      <p className="mt-2 mb-6 text-muted-foreground">This is our mistake. Please try again.</p>
      <Button onClick={() => window.location.reload()}>Load the page again</Button>
    </main>
  );
}
