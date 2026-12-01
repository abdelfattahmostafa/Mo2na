import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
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
    api.getCurrentUser()
      .then((user) => {
        if (!active) return;
        const nextSession = { ...savedSession, user };
        persistSession(nextSession);
        setSession(nextSession);
      })
      .catch((error) => {
        if (!active) return;
        localStorage.removeItem(SESSION_KEY);
        setSession(null);
        const sessionMessage = error.code === 'UNAUTHORIZED' || error.code === 'UNAUTHENTICATED'
          ? 'Your session expired. Please sign in again.'
          : `Unable to validate your session: ${error.message}`;
        navigate('/login', { replace: true, state: { sessionMessage } });
      })
      .finally(() => {
        if (active) setAuthLoading(false);
      });

    return () => { active = false; };
  }, [navigate]);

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
    window.addEventListener('mouna:session-expired', expireSession);
    return () => window.removeEventListener('mouna:session-expired', expireSession);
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
    const nextSession = { ...session, user };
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
