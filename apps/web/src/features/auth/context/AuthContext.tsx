import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { setUnauthorizedHandler } from '../../../services/api-client';
import { authApi } from '../services/auth-api';
import type {
  AuthStatus,
  AuthUser,
  LoginPayload,
  RegisterPayload,
  RegistrationMode,
} from '../types';
import { AuthContext, type AuthContextValue } from './auth-context';

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<AuthStatus>('loading');
  const [user, setUser] = useState<AuthUser | null>(null);
  const [registrationMode, setRegistrationMode] = useState<RegistrationMode>('open');

  const refreshMe = useCallback(async () => {
    const res = await authApi.getStatus();
    setRegistrationMode(res.registrationMode);
    if (res.authenticated && res.user) {
      setUser(res.user);
      setStatus('authenticated');
    } else {
      setUser(null);
      setStatus('unauthenticated');
    }
  }, []);

  useEffect(() => {
    let active = true;

    void authApi
      .getStatus()
      .then((res) => {
        if (!active) return;
        setRegistrationMode(res.registrationMode);
        if (res.authenticated && res.user) {
          setUser(res.user);
          setStatus('authenticated');
        } else {
          setUser(null);
          setStatus('unauthenticated');
        }
      })
      .catch(() => {
        if (!active) return;
        setUser(null);
        setStatus('unauthenticated');
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      queryClient.clear();
      setUser(null);
      setStatus('unauthenticated');
    });

    return () => {
      setUnauthorizedHandler(null);
    };
  }, [queryClient]);

  const login = useCallback(
    async (payload: LoginPayload): Promise<AuthUser> => {
      const res = await authApi.login(payload);
      queryClient.clear();
      setUser(res.user);
      setStatus('authenticated');
      return res.user;
    },
    [queryClient],
  );

  const register = useCallback(
    async (payload: RegisterPayload): Promise<AuthUser> => {
      const res = await authApi.register(payload);
      queryClient.clear();
      setUser(res.user);
      setStatus('authenticated');
      return res.user;
    },
    [queryClient],
  );

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } catch {
      // Clear local session state even if network request fails.
    } finally {
      queryClient.clear();
      setUser(null);
      setStatus('unauthenticated');
    }

    try {
      const res = await authApi.getStatus();
      setRegistrationMode(res.registrationMode);
    } catch {
      // Ignore refresh failure on logout.
    }
  }, [queryClient]);

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      user,
      registrationMode,
      login,
      register,
      logout,
      refreshMe,
      setRegistrationMode,
    }),
    [status, user, registrationMode, login, register, logout, refreshMe],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
