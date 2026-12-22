import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import api from '../api/axios';
import type { UserRole } from '../lib/format';

interface User {
  id: number;
  username: string;
  email: string;
  phone?: string | null;
  role: UserRole;
}

interface AuthContextType {
  user: User | null;
  token: string | null;
  /** true, доки за збереженим токеном не завантажено користувача. */
  loading: boolean;
  login: (token: string, userData: User) => void;
  logout: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(localStorage.getItem('token'));

  const login = (newToken: string, userData: User) => {
    localStorage.setItem('token', newToken);
    setToken(newToken);
    setUser(userData);
  };

  const logout = useCallback(() => {
    localStorage.removeItem('token');
    setToken(null);
    setUser(null);
  }, []);

  useEffect(() => {
    // Виходимо, лише коли сервер відхилив токен. Обрив звʼязку чи «сонний» хостинг — не привід.
    const interceptor = api.interceptors.response.use(undefined, (error) => {
      const isLoginAttempt = String(error.config?.url).endsWith('/auth/login');
      if (error.response?.status === 401 && !isLoginAttempt) logout();
      return Promise.reject(error);
    });

    return () => api.interceptors.response.eject(interceptor);
  }, [logout]);

  const needsUser = Boolean(token) && !user;

  useEffect(() => {
    if (!needsUser) return;

    let active = true;
    let retry: ReturnType<typeof setTimeout> | undefined;

    const loadUser = async () => {
      try {
        const response = await api.get<User>('/auth/me');
        if (active) setUser(response.data);
      } catch (error) {
        const status = (error as { response?: { status?: number } }).response?.status;
        if (!active || status === 401) return;
        if (status === 404) logout();
        else retry = setTimeout(loadUser, 3000);
      }
    };

    loadUser();

    return () => {
      active = false;
      clearTimeout(retry);
    };
  }, [needsUser, logout]);

  const loading = needsUser;

  return (
    <AuthContext.Provider value={{ user, token, loading, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
};
