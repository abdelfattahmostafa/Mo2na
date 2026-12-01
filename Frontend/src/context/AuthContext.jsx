import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import * as mockApi from '../api/mockApi';

const AuthContext = createContext(null);
const SESSION_KEY = 'mouna.session.v1';
const allowedRoles = ['OWNER', 'MANAGER', 'CASHIER', 'STOREKEEPER'];

function readSession() {
  const stored = localStorage.getItem(SESSION_KEY);
  if (!stored) return null;
  try {
    const session = JSON.parse(stored);
    return session?.user?.role && allowedRoles.includes(session.user.role) ? session : null;
  } catch (error) {
    console.error('Unable to restore the saved session.', error);
    localStorage.removeItem(SESSION_KEY);
    return null;
  }
}

export function AuthProvider({ children }) {
  const [session, setSession] = useState(readSession);
  const login = useCallback(async (credentials) => {
    const user = await mockApi.login(credentials);
    const nextSession = { user };
    localStorage.setItem(SESSION_KEY, JSON.stringify(nextSession));
    setSession(nextSession);
    return user;
  }, []);

  const changePassword = useCallback(async (currentPassword, newPassword) => {
    if (!session?.user) throw new Error('You must be signed in to change your password.');
    const user = await mockApi.changePassword(session.user.userId, currentPassword, newPassword);
    const nextSession = { ...session, user };
    localStorage.setItem(SESSION_KEY, JSON.stringify(nextSession));
    setSession(nextSession);
    return user;
  }, [session]);

  const logout = useCallback(() => {
    localStorage.removeItem(SESSION_KEY);
    setSession(null);
  }, []);

  const value = useMemo(() => ({
    user: session?.user || null,
    isAuthenticated: Boolean(session?.user),
    login,
    changePassword,
    logout
  }), [session, login, changePassword, logout]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside AuthProvider.');
  return context;
}
