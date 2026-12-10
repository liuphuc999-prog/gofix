import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { signInWithPopup, signOut } from 'firebase/auth';
import { auth, googleAuthProvider } from '../lib/firebase.ts';
import type { AuthUser, BootstrapData } from '../types/gofix.ts';

interface AuthContextValue {
  user: AuthUser | null;
  unreadNotifications: number;
  bootstrap: BootstrapData | null;
  loadingAuth: boolean;
  refreshSession: () => Promise<AuthUser | null>;
  refreshBootstrap: () => Promise<void>;
  loginWithGoogle: () => Promise<AuthUser | null>;
  logout: () => Promise<void>;
  apiFetch: <T = unknown>(url: string, init?: RequestInit) => Promise<T>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [bootstrap, setBootstrap] = useState<BootstrapData | null>(null);
  const [loadingAuth, setLoadingAuth] = useState(true);

  const apiFetch = useCallback(async <T = unknown>(url: string, init?: RequestInit): Promise<T> => {
    const headers = new Headers(init?.headers || {});
    if (!headers.has('Content-Type') && init?.body && typeof init.body === 'string') {
      headers.set('Content-Type', 'application/json');
    }
    headers.set('X-Requested-With', 'GOFIX-App');

    const res = await fetch(url, {
      ...init,
      headers,
      credentials: 'include',
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error((data as { error?: string }).error || `Lỗi máy chủ (${res.status})`);
    }
    return data as T;
  }, []);

  const refreshBootstrap = useCallback(async () => {
    try {
      const data = await apiFetch<BootstrapData>('/api/bootstrap');
      setBootstrap(data);
    } catch (err) {
      console.error('Bootstrap fetch error:', err);
    }
  }, [apiFetch]);

  const refreshSession = useCallback(async (): Promise<AuthUser | null> => {
    setLoadingAuth(true);
    try {
      const res = await fetch('/api/auth/me', {
        credentials: 'include',
        headers: { 'X-Requested-With': 'GOFIX-App' },
      });
      if (!res.ok) {
        setUser(null);
        setUnreadNotifications(0);
        return null;
      }
      const data = (await res.json()) as {
        user: AuthUser;
        unreadNotifications: number;
      };
      setUser(data.user);
      setUnreadNotifications(data.unreadNotifications || 0);
      return data.user;
    } catch {
      setUser(null);
      setUnreadNotifications(0);
      return null;
    } finally {
      setLoadingAuth(false);
    }
  }, []);

  useEffect(() => {
    refreshBootstrap();
    refreshSession();
  }, [refreshBootstrap, refreshSession]);

  const loginWithGoogle = useCallback(async (): Promise<AuthUser | null> => {
    setLoadingAuth(true);
    try {
      const cred = await signInWithPopup(auth, googleAuthProvider);
      const idToken = await cred.user.getIdToken();
      await apiFetch('/api/auth/firebase-session', {
        method: 'POST',
        body: JSON.stringify({ idToken }),
      });
      return await refreshSession();
    } finally {
      setLoadingAuth(false);
    }
  }, [apiFetch, refreshSession]);

  const logout = useCallback(async () => {
    try {
      await fetch('/api/auth/logout', {
        method: 'POST',
        credentials: 'include',
        headers: { 'X-Requested-With': 'GOFIX-App' },
      });
    } catch {
      // Ignore network errors on logout
    }
    try {
      await signOut(auth);
    } catch {
      // Ignore if not Firebase signed in
    }
    setUser(null);
    setUnreadNotifications(0);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        unreadNotifications,
        bootstrap,
        loadingAuth,
        refreshSession,
        refreshBootstrap,
        loginWithGoogle,
        logout,
        apiFetch,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
