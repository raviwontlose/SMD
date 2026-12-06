import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiCall, getStoredToken, setStoredToken } from '../services/api';
import { AuthUser } from '../types/sevarthi';

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  needsBootstrap: boolean;
  login: (username: string, password: string) => Promise<{ ok: boolean; message?: string }>;
  bootstrapAdmin: (payload: { name: string; username: string; email: string; password: string }) => Promise<{ ok: boolean; message?: string }>;
  logout: () => Promise<void>;
  refreshBootstrapStatus: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [needsBootstrap, setNeedsBootstrap] = useState(false);

  const refreshBootstrapStatus = useCallback(async () => {
    const bootRes = await apiCall<{ needsBootstrap: boolean }>('auth.bootstrapStatus', {}, '');
    if (bootRes.ok && bootRes.data) {
      setNeedsBootstrap(bootRes.data.needsBootstrap);
    }
  }, []);

  useEffect(() => {
    let active = true;
    async function init() {
      const token = getStoredToken();
      if (token) {
        const meRes = await apiCall<{ user: AuthUser }>('auth.me', {}, token);
        if (active) {
          if (meRes.ok && meRes.data?.user) {
            setUser(meRes.data.user);
            setNeedsBootstrap(false);
            setLoading(false);
            return;
          } else {
            setStoredToken('');
          }
        }
      }
      await refreshBootstrapStatus();
      if (active) setLoading(false);
    }
    init();
    return () => {
      active = false;
    };
  }, [refreshBootstrapStatus]);

  const login = useCallback(async (username: string, password: string) => {
    const res = await apiCall<{ token: string; user: AuthUser }>('auth.login', { username, password }, '');
    if (res.ok && res.data?.token) {
      setStoredToken(res.data.token);
      setUser(res.data.user);
      setNeedsBootstrap(false);
      return { ok: true };
    }
    return { ok: false, message: res.error?.message || 'Sign in failed.' };
  }, []);

  const bootstrapAdmin = useCallback(
    async (payload: { name: string; username: string; email: string; password: string }) => {
      const res = await apiCall('auth.bootstrapAdmin', payload, '');
      if (!res.ok) {
        return { ok: false, message: res.error?.message || 'Failed to create initial admin.' };
      }
      return login(payload.username, payload.password);
    },
    [login]
  );

  const logout = useCallback(async () => {
    if (getStoredToken()) {
      await apiCall('auth.logout', {});
    }
    setStoredToken('');
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading, needsBootstrap, login, bootstrapAdmin, logout, refreshBootstrapStatus }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
