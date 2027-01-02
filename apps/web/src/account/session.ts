import type { Account, Login, SignUp } from '@j-network/api';
import {
  MutationCache,
  QueryCache,
  QueryClient,
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { useNavigate } from 'react-router';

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
  // Several parts of a page need the account. Within a minute they share one answer.
  staleTime: 60_000,
});

/** The account that is logged in. Layout shows a page only after this is known. */
export function useAccount(): Account | null {
  return useQuery(accountQuery).data ?? null;
}

/** Call this when we learn who is logged in from another answer than the one to "me". */
async function setAccount(client: QueryClient, account: Account | null): Promise<void> {
  // A question that is still on its way was asked before the change, so its answer is outdated.
  await client.cancelQueries(accountQuery);
  client.setQueryData(accountQuery.queryKey, account);
}

/**
 * Call this when someone is logged out.
 *
 * BEST PRACTICE: forget everything that was loaded, not only the name. On a shared computer the next
 * person could otherwise see the private data of the last one for a moment.
 */
async function forgetAccount(client: QueryClient): Promise<void> {
  await setAccount(client, null);
  client.removeQueries({ predicate: ({ queryKey }) => queryKey[0] !== accountQuery.queryKey[0] });
}

const logIn = (login: Login) => callApi<Account>('POST', '/auth/login', login);

export function useLogIn() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: logIn,
    onSuccess: (account) => setAccount(client, account),
  });
}

/** Creates the account and logs in. Returns null when only the login didn't work. */
export function useSignUp() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (signUp: SignUp): Promise<Account | null> => {
      await callApi('POST', '/auth/sign-up', signUp);
      // From here on the account exists. An error now must not look like a failed sign-up, because
      // the next try would say that the email is already used.
      return logIn(signUp).catch(() => null);
    },
    onSuccess: (account) => account && setAccount(client, account),
  });
}

/** Logs out on this device, or on all of them with the other address. */
export function useLogOut(path: '/auth/logout' | '/auth/logout-all' = '/auth/logout') {
  const client = useQueryClient();
  const navigate = useNavigate();
  return useMutation({
    mutationFn: () => callApi('POST', path),
    onSuccess: async () => {
      // Leave first. MembersOnly would otherwise bring the next person who logs in back to this page.
      await navigate('/');
      await forgetAccount(client);
    },
  });
}

/** The store for everything we load from the API. */
export function createQueryClient(): QueryClient {
  // A session can end at any time. Whichever request notices it first, the whole app reacts.
  const onError = (error: Error) => {
    if (isLoggedOut(error)) {
      void forgetAccount(client);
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
