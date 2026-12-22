import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import api, { SESSION_EXPIRED } from '../services/api';
import type { Role } from '../types';

export type User = {
  _id: string;
  name: string;
  email: string;
  role: Role;
};

type AuthContextType = {
  user: User | null;
  token: string | null;
  login: (email: string, password: string) => Promise<void>;
  register: (payload: {
    name: string;
    email: string;
    password: string;
    role: string;
    contactNumber?: string;
    inviteCode?: string;
  }) => Promise<void>;
  demoLogin: (role: Role) => Promise<void>;
  logout: () => void;
};

/** Broken or half-written storage must not stop the app from opening. */
function storedUser(): User | null {
  try {
    return JSON.parse(localStorage.getItem('user') || 'null');
  } catch {
    return null;
  }
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(() => localStorage.getItem('token'));
  const [user, setUser] = useState<User | null>(storedUser);

  const saveAuth = useCallback(({ token: nextToken, ...nextUser }: User & { token: string }) => {
    localStorage.setItem('token', nextToken);
    localStorage.setItem('user', JSON.stringify(nextUser));
    setToken(nextToken);
    setUser(nextUser);
  }, []);

  const logout = useCallback(() => {
    // Loaded on demand, so the landing page does not download the socket client.
    import('../lib/socket').then((m) => m.closeSocket());
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    setToken(null);
    setUser(null);
  }, []);

  useEffect(() => {
    window.addEventListener(SESSION_EXPIRED, logout);
    return () => window.removeEventListener(SESSION_EXPIRED, logout);
  }, [logout]);

  const value = useMemo<AuthContextType>(() => ({
    user,
    token,
    logout,
    login: async (email, password) => {
      saveAuth((await api.post('/api/auth/login', { email, password })).data.data);
    },
    // Signing up already returns a token, so nobody has to type their password twice.
    register: async (payload) => {
      saveAuth((await api.post('/api/auth/register', payload)).data.data);
    },
    demoLogin: async (role) => {
      saveAuth((await api.post('/api/auth/demo', { role })).data.data);
    },
  }), [user, token, logout, saveAuth]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return context;
}
