import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import * as api from '../api';
import { useMockApi } from '../api';

const AuthContext = createContext(null);
const SESSION_KEY = 'mouna.session.v1';
const allowedRoles = ['OWNER', 'MANAGER', 'CASHIER', 'STOREKEEPER'];

function readSession() {
  const stored = localStorage.getItem(SESSION_KEY);
  if (!stored) return null;
  try {
    const session = JSON.parse(stored);
    if (!session?.user?.role || !allowedRoles.includes(session.user.role) || (!useMockApi && !session.accessToken)) {
      localStorage.removeItem(SESSION_KEY);
      return null;
    }
    return session;
  } catch (error) {
    console.error('Unable to restore the saved session.', error);
    localStorage.removeItem(SESSION_KEY);
    return null;
  }
}

function persistSession(session) {
  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
}

export function AuthProvider({ children }) {
  const navigate = useNavigate();
  const navigateRef = useRef(navigate);
  navigateRef.current = navigate;
  const [session, setSession] = useState(readSession);
  const [authLoading, setAuthLoading] = useState(() => {
    const savedSession = readSession();
    return Boolean(!useMockApi && savedSession?.accessToken);
  });

  useEffect(() => {
    const savedSession = readSession();
    if (!savedSession?.accessToken || useMockApi) {
      setAuthLoading(false);
      return undefined;
    }

    let active = true;
    let unloading = false;
    const controller = typeof AbortController === 'function' ? new AbortController() : null;

    const handlePageUnload = () => {
      unloading = true;
      controller?.abort();
    };

    window.addEventListener('beforeunload', handlePageUnload);
    window.addEventListener('pagehide', handlePageUnload);

    api.getCurrentUser(controller ? { signal: controller.signal } : undefined)
      .then((user) => {
        if (!active || unloading) return;
        const latestSession = readSession();
        if (!latestSession?.accessToken) return;
        const nextSession = { ...latestSession, user };
        persistSession(nextSession);
        setSession(nextSession);
      })
      .catch((error) => {
        if (!active || unloading || error?.name === 'AbortError') return;
        const isAuthFailure = (
          error?.status === 401
          || error?.code === 'UNAUTHORIZED'
          || error?.code === 'UNAUTHENTICATED'
          || error?.code === 'USER_NOT_FOUND'
        );
        if (!isAuthFailure) return;
        localStorage.removeItem(SESSION_KEY);
        setSession(null);
        const sessionMessage = error.code === 'USER_NOT_FOUND'
          ? `Unable to validate your session: ${error.message}`
          : 'Your session expired. Please sign in again.';
        navigateRef.current('/login', { replace: true, state: { sessionMessage } });
      })
      .finally(() => {
        if (active && !unloading) setAuthLoading(false);
      });

    return () => {
      active = false;
      controller?.abort();
      window.removeEventListener('beforeunload', handlePageUnload);
      window.removeEventListener('pagehide', handlePageUnload);
    };
  }, []);

  useEffect(() => {
    function expireSession() {
      localStorage.removeItem(SESSION_KEY);
      setSession(null);
      setAuthLoading(false);
      navigate('/login', {
        replace: true,
        state: { sessionMessage: 'Your session expired. Please sign in again.' }
      });
    }
    function syncRefreshedSession(event) {
      const updated = event?.detail || readSession();
      if (updated) setSession(updated);
    }
    function syncStorageSession(event) {
      if (event.key !== SESSION_KEY) return;
      const latest = readSession();
      setSession(latest);
      if (!latest) {
        setAuthLoading(false);
        navigate('/login', { replace: true });
      }
    }
    window.addEventListener('mouna:session-expired', expireSession);
    window.addEventListener('mouna:session-refreshed', syncRefreshedSession);
    window.addEventListener('storage', syncStorageSession);
    return () => {
      window.removeEventListener('mouna:session-expired', expireSession);
      window.removeEventListener('mouna:session-refreshed', syncRefreshedSession);
      window.removeEventListener('storage', syncStorageSession);
    };
  }, [navigate]);

  const login = useCallback(async (credentials) => {
    const result = await api.login(credentials);
    if (!result?.user || !allowedRoles.includes(result.user.role)) {
      throw new Error('The server returned an invalid user profile.');
    }
    const nextSession = {
      user: result.user,
      accessToken: result.accessToken || null,
      refreshToken: result.refreshToken || null
    };
    persistSession(nextSession);
    setSession(nextSession);
    setAuthLoading(false);
    return result.user;
  }, []);

  const changePassword = useCallback(async (currentPassword, newPassword, confirmPassword = newPassword) => {
    if (!session?.user) throw new Error('You must be signed in to change your password.');
    const result = await api.changePassword(
      session.user.userId,
      currentPassword,
      newPassword,
      confirmPassword
    );
    const user = { ...session.user, mustChangePassword: result.mustChangePassword ?? false };
    const nextSession = {
      ...session,
      user,
      ...(result.accessToken ? { accessToken: result.accessToken } : {}),
      ...(result.refreshToken ? { refreshToken: result.refreshToken } : {})
    };
    persistSession(nextSession);
    setSession(nextSession);
    return user;
  }, [session]);

  const logout = useCallback(async () => {
    try {
      if (session?.accessToken || useMockApi) await api.logout(session?.refreshToken);
    } catch (error) {
      console.warn('Unable to revoke the server session during logout.', error);
    } finally {
      localStorage.removeItem(SESSION_KEY);
      setSession(null);
      setAuthLoading(false);
    }
  }, [session]);

  const value = useMemo(() => ({
    user: session?.user || null,
    isAuthenticated: Boolean(session?.user),
    authLoading,
    login,
    changePassword,
    logout
  }), [session, authLoading, login, changePassword, logout]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside AuthProvider.');
  return context;
}
