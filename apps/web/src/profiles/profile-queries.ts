import type { EditProfile, Profile } from '@j-network/api';
import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';

import { accountQuery } from '@/account/session';
import { callApi } from '@/api/call-api';

const pathOf = (id: string) => `/profiles/${encodeURIComponent(id)}`;

export const profileQuery = (id: string) =>
  queryOptions({
    queryKey: ['profile', id],
    queryFn: () => callApi<Profile>('GET', pathOf(id)),
  });

export function useEditProfile(id: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (changes: EditProfile) => callApi<Profile>('PATCH', pathOf(id), changes),
    onSuccess: async (profile) => {
      // Show what the server saved, not what was typed. It removes spaces around the name, for example.
      client.setQueryData(profileQuery(id).queryKey, profile);
      // The header shows the name too.
      await client.invalidateQueries(accountQuery);
    },
  });
}
