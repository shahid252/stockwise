import {
  createContext,
  use,
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { toast } from 'sonner';
import { api, refreshSession, session } from '@/lib/api-client';
import { can, type Permission } from '@/lib/permissions';
import { queryClient } from '@/lib/query-client';
import type { AuthSession, User } from '@/types/api';

export interface SignUpInput {
  name: string;
  email: string;
  password: string;
  companyName?: string;
  phone?: string;
  country?: string;
  shopCategories?: string[];
}

export type AuthStatus = 'loading' | 'authenticated' | 'unauthenticated';

interface AuthContextValue {
  status: AuthStatus;
  user: User | null;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (input: SignUpInput) => Promise<void>;
  signOut: () => Promise<void>;
  /** Replace the cached user after the profile was edited. */
  setUser: (user: User) => void;
  can: (permission: Permission) => boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>('loading');
  const [user, setUser] = useState<User | null>(null);

  const clear = useCallback(() => {
    session.setAccessToken(null);
    queryClient.clear();
    setUser(null);
    setStatus('unauthenticated');
  }, []);

  // The access token is memory-only, so on every page load the session is restored from the
  // refresh cookie. No cookie (or an expired one) simply means "signed out".
  useEffect(() => {
    let active = true;
    void refreshSession().then((restored) => {
      if (!active) return;
      if (restored) {
        setUser(restored.user);
        setStatus('authenticated');
      } else {
        setStatus('unauthenticated');
      }
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    session.onExpired(() => {
      clear();
      toast.info('Your session has ended. Please sign in again.');
    });
    session.onRefreshed((refreshed) => setUser(refreshed.user));
    return () => {
      session.onExpired(null);
      session.onRefreshed(null);
    };
  }, [clear]);

  const signIn = useCallback(async (email: string, password: string) => {
    const result = await api.post<AuthSession>(
      '/auth/login',
      { email, password },
      { skipAuthRefresh: true },
    );
    session.setAccessToken(result.accessToken);
    queryClient.clear();
    setUser(result.user);
    setStatus('authenticated');
  }, []);

  const signUp = useCallback(async (input: SignUpInput) => {
    const result = await api.post<AuthSession>('/auth/signup', input, { skipAuthRefresh: true });
    session.setAccessToken(result.accessToken);
    queryClient.clear();
    setUser(result.user);
    setStatus('authenticated');
  }, []);

  const signOut = useCallback(async () => {
    try {
      await api.post('/auth/logout', undefined, { skipAuthRefresh: true });
    } catch {
      // Signing out locally must work even when the server cannot be reached.
    }
    clear();
  }, [clear]);

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      user,
      signIn,
      signUp,
      signOut,
      setUser,
      can: (permission) => can(user?.role, permission),
    }),
    [status, user, signIn, signUp, signOut],
  );

  return <AuthContext value={value}>{children}</AuthContext>;
}

export function useAuth(): AuthContextValue {
  const context = use(AuthContext);
  if (!context) throw new Error('useAuth must be used inside <AuthProvider>');
  return context;
}
