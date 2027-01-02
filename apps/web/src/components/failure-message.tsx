import { Alert, AlertDescription } from '@/components/ui/alert';

/** Shows what went wrong with a request. Shows nothing when there is no error. */
export function FailureMessage({ error }: { error: Error | null }) {
  return (
    error && (
      <Alert variant="destructive">
        <AlertDescription>{error.message}</AlertDescription>
      </Alert>
    )
  );
}
