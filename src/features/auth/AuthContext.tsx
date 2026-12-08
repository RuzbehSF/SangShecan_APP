import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  apiClient,
  AUTH_UNAUTHORIZED_EVENT,
  JWT_STORAGE_KEY,
} from '@/shared/api/client';

const CACHED_USER_KEY = 'smartbeton_cached_user';

export interface AuthUser {
  id: string;
  email?: string;
  firstName?: string;
  lastName?: string;
  displayName?: string;
  role?: string;
  rbacRoleCode?: string;
  isSystemAdmin?: boolean;
  permissions?: string[];
  [key: string]: unknown;
}

export interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  authenticated: boolean;
  signIn: (params: { email: string; password: string }) => Promise<void>;
  signOut: () => void;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function readCachedUser(): AuthUser | null {
  try {
    const raw = localStorage.getItem(CACHED_USER_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as AuthUser;
  } catch {
    return null;
  }
}

function writeCachedUser(user: AuthUser | null): void {
  try {
    if (user) {
      localStorage.setItem(CACHED_USER_KEY, JSON.stringify(user));
    } else {
      localStorage.removeItem(CACHED_USER_KEY);
    }
  } catch {
    // ignore storage error
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshProfile = useCallback(async () => {
    const token = localStorage.getItem(JWT_STORAGE_KEY);
    if (!token) {
      setUser(null);
      writeCachedUser(null);
      setLoading(false);
      return;
    }

    try {
      const res = await apiClient.get('/auth/profile', { skipGlobalErrorToast: true });
      const profile = (res.data?.data ?? res.data) as AuthUser;
      setUser(profile);
      writeCachedUser(profile);
    } catch (err: unknown) {
      const hasResponse =
        typeof err === 'object' &&
        err !== null &&
        ('statusCode' in err || ('response' in err && Boolean((err as { response?: unknown }).response)));

      if (!hasResponse) {
        const cached = readCachedUser();
        if (cached) {
          setUser(cached);
        } else {
          setUser({ id: 'offline-user', displayName: 'کارشناس کارگاه (آفلاین)' });
        }
      } else {
        localStorage.removeItem(JWT_STORAGE_KEY);
        writeCachedUser(null);
        setUser(null);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshProfile();
  }, [refreshProfile]);

  useEffect(() => {
    const handleUnauthorized = () => {
      setUser(null);
      writeCachedUser(null);
    };
    window.addEventListener(AUTH_UNAUTHORIZED_EVENT, handleUnauthorized);
    return () => window.removeEventListener(AUTH_UNAUTHORIZED_EVENT, handleUnauthorized);
  }, []);

  const signIn = useCallback(async ({ email, password }: { email: string; password: string }) => {
    const res = await apiClient.post(
      '/auth/login',
      { email, password },
      { skipGlobalErrorToast: true },
    );
    const accessToken = res.data?.data?.accessToken || res.data?.accessToken;
    if (!accessToken) {
      throw new Error('توکن دسترسی در پاسخ سرور یافت نشد');
    }
    localStorage.setItem(JWT_STORAGE_KEY, accessToken);

    const userFromLogin = (res.data?.data?.user || res.data?.user) as AuthUser | undefined;
    if (userFromLogin) {
      setUser(userFromLogin);
      writeCachedUser(userFromLogin);
    }
    await refreshProfile();
  }, [refreshProfile]);

  const signOut = useCallback(() => {
    localStorage.removeItem(JWT_STORAGE_KEY);
    writeCachedUser(null);
    setUser(null);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      loading,
      authenticated: Boolean(user),
      signIn,
      signOut,
      refreshProfile,
    }),
    [user, loading, signIn, signOut, refreshProfile],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuthContext(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuthContext must be used within AuthProvider');
  }
  return ctx;
}
