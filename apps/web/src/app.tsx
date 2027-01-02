import { QueryClientProvider } from '@tanstack/react-query';
import { type ComponentProps, useState } from 'react';
import { RouterProvider } from 'react-router/dom';

import { createQueryClient } from './account/session';

/** The tests start the app with a router that has no real address bar. */
export function App({ router }: Pick<ComponentProps<typeof RouterProvider>, 'router'>) {
  const [queryClient] = useState(createQueryClient);
  return (
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  );
}
