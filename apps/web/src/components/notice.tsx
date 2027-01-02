import type { ReactNode } from 'react';

import { Alert, AlertDescription } from '@/components/ui/alert';

/** Good or neutral news. Screen readers read it out when they are ready, without interrupting. */
export function Notice({ children }: { children: ReactNode }) {
  return (
    <Alert role="status">
      <AlertDescription>{children}</AlertDescription>
    </Alert>
  );
}
