import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, type Query } from '@/lib/api-client';
import { queryKeys } from '@/lib/query-client';
import type { User, UserRole, UserStatus } from '@/types/api';

/** List filters: `role`, `status`. Sort keys: name, email, role, lastLoginAt, createdAt. */
export interface CreateUserInput {
  name: string;
  email: string;
  role: UserRole;
  /** Initial password, 8–128 characters. The member changes it after signing in. */
  password: string;
}

export interface UpdateUserInput {
  name?: string;
  email?: string;
  role?: UserRole;
  status?: UserStatus;
}

export function useUsers(query: Query) {
  return useQuery({
    queryKey: [...queryKeys.users, 'list', query],
    queryFn: () => api.list<User>('/users', query),
    placeholderData: keepPreviousData,
  });
}

function invalidate(client: ReturnType<typeof useQueryClient>) {
  return Promise.all([
    client.invalidateQueries({ queryKey: queryKeys.users }),
    client.invalidateQueries({ queryKey: queryKeys.analytics }),
  ]);
}

export function useCreateUser() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateUserInput) => api.post<User>('/users', input),
    onSuccess: () => invalidate(client),
  });
}

export function useUpdateUser() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...input }: UpdateUserInput & { id: string }) => api.patch<User>(`/users/${id}`, input),
    onSuccess: () => invalidate(client),
  });
}

/** Sets a new password and signs the member out everywhere. */
export function useResetUserPassword() {
  return useMutation({
    mutationFn: ({ id, password }: { id: string; password: string }) =>
      api.post<void>(`/users/${id}/reset-password`, { password }),
  });
}
