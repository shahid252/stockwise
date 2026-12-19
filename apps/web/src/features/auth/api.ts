import { useMutation, useQuery } from '@tanstack/react-query';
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

/** Whether the API accepts public sign-ups (ALLOW_SIGNUP). */
export function useSignupEnabled() {
  return useQuery({
    queryKey: ['auth', 'signup-status'],
    queryFn: () => api.get<{ enabled: boolean }>('/auth/signup-status', { skipAuthRefresh: true }),
    staleTime: 5 * 60_000,
  });
}

/** Ask for a password-reset link. The answer is the same whether or not the email has an account. */
export function useForgotPassword() {
  return useMutation({
    mutationFn: (input: { email: string }) =>
      api.post<void>('/auth/forgot-password', input, { skipAuthRefresh: true }),
  });
}

/** Choose a new password with the token from a reset link. */
export function useResetPassword() {
  return useMutation({
    mutationFn: (input: { token: string; newPassword: string }) =>
      api.post<void>('/auth/reset-password', input, { skipAuthRefresh: true }),
  });
}
