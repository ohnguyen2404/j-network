import type { LoginMethods } from '@j-network/api';
import { queryOptions } from '@tanstack/react-query';

import { callApi } from '@/api/call-api';

/** How the person can log in: with a password, with Google, or both. */
export const loginMethodsQuery = queryOptions({
  queryKey: ['login-methods'],
  queryFn: () => callApi<LoginMethods>('GET', '/auth/login-methods'),
});
