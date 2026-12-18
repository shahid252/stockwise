import { useMutation } from '@tanstack/react-query';
import { api } from '@/lib/api-client';
import type { User } from '@/types/api';

/** Edit the signed-in member's own display name. */
export function useUpdateProfile() {
  return useMutation({
    mutationFn: (input: { name: string }) => api.patch<User>('/auth/me', input),
  });
}

/** Change the signed-in member's password. Other sessions are signed out; this one continues. */
export function useChangePassword() {
  return useMutation({
    mutationFn: (input: { currentPassword: string; newPassword: string }) =>
      api.post<void>('/auth/change-password', input),
  });
}
