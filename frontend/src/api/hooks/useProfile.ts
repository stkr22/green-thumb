import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { api, jsonBody } from '../client';
import { authSessionsQuery, meQuery } from '../queries';
import type { ApiTokenCreate, ApiTokenRead, UserRead, UserUpdate } from '../types';

export function useMe() {
  return useQuery(meQuery);
}

export function useUpdateMe() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: UserUpdate) => api<UserRead>('/auth/me', { method: 'PATCH', ...jsonBody(payload) }),
    onSuccess: (me) => queryClient.setQueryData(meQuery.queryKey, me),
  });
}

export function useTestNotification() {
  return useMutation({
    mutationFn: () => api<{ detail: string }>('/api/v1/notifications/test', { method: 'POST' }),
  });
}

export function useMintApiToken() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: ApiTokenCreate) =>
      api<ApiTokenRead>('/auth/api-token', { method: 'POST', ...jsonBody(payload) }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: authSessionsQuery.queryKey }),
  });
}

/** Signed-in browsers and API tokens of the current user. */
export function useAuthSessions() {
  return useQuery(authSessionsQuery);
}

export function useRevokeAuthSession() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (sessionId: string) => api<void>(`/auth/sessions/${sessionId}`, { method: 'DELETE' }),
    // Also after a failure: a 404 means it was already revoked elsewhere.
    onSettled: () => queryClient.invalidateQueries({ queryKey: authSessionsQuery.queryKey }),
  });
}
