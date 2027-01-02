import type { Account } from '@j-network/api';
import {
  MutationCache,
  QueryCache,
  QueryClient,
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';

import { ApiFailure, callApi } from '@/api/call-api';

/**
 * Who is logged in? "null" means nobody.
 *
 * BEST PRACTICE: ask the server, and don't keep "isLoggedIn" in the browser's storage. Only the
 * server knows whether a session still exists. Someone may have logged out all devices on their phone.
 */
export const accountQuery = queryOptions({
  queryKey: ['account'],
  queryFn: async (): Promise<Account | null> => {
    try {
      return await callApi<Account>('GET', '/auth/me');
    } catch (error) {
      if (isLoggedOut(error)) {
        return null;
      }
      throw error;
    }
  },
});

/** The account that is logged in. Layout shows a page only after this is known. */
export function useAccount(): Account | null {
  return useQuery(accountQuery).data ?? null;
}

/**
 * Call this when someone is logged out.
 *
 * BEST PRACTICE: forget everything that was loaded, not only the name. On a shared computer the next
 * person could otherwise see the private data of the last one for a moment.
 */
export function forgetAccount(client: QueryClient): void {
  client.removeQueries({ predicate: ({ queryKey }) => queryKey[0] !== accountQuery.queryKey[0] });
  client.setQueryData(accountQuery.queryKey, null);
}

export function useLogOut() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => callApi('POST', '/auth/logout'),
    onSuccess: () => forgetAccount(client),
  });
}

/** The store for everything we load from the API. */
export function createQueryClient(): QueryClient {
  // A session can end at any time. Whichever request notices it first, the whole app reacts.
  const onError = (error: Error) => {
    if (isLoggedOut(error)) {
      forgetAccount(client);
    }
  };
  const client = new QueryClient({
    queryCache: new QueryCache({ onError }),
    mutationCache: new MutationCache({ onError }),
    defaultOptions: {
      queries: {
        // Trying again helps when the server is down for a moment, but not when it has said no.
        retry: (failures, error) =>
          failures < 2 &&
          !(error instanceof ApiFailure && error.status >= 400 && error.status < 500),
      },
    },
  });
  return client;
}

function isLoggedOut(error: unknown): boolean {
  return error instanceof ApiFailure && error.code === 'NOT_LOGGED_IN';
}
