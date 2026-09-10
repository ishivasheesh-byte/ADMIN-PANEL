import { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import api from '../lib/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [admin, setAdmin] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem('accessToken');
    if (!token) {
      setLoading(false);
      return;
    }
    api.get('/auth/me')
      .then(({ data }) => setAdmin(data.data))
      .catch(() => {
        localStorage.removeItem('accessToken');
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    const handleLogout = () => {
      localStorage.removeItem('accessToken');
      setAdmin(null);
    };
    window.addEventListener('auth:logout', handleLogout);
    return () => window.removeEventListener('auth:logout', handleLogout);
  }, []);

  const login = useCallback(async (email, password) => {
    const { data } = await api.post('/auth/login', { email, password });
    localStorage.setItem('accessToken', data.data.accessToken);
    setAdmin(data.data.admin);
    return data.data;
  }, []);

  const logout = useCallback(async () => {
    try {
      await api.post('/auth/logout');
    } catch {
      // ignore — clear locally regardless
    }
    localStorage.removeItem('accessToken');
    setAdmin(null);
  }, []);

  const hasPermission = useCallback((permission) => {
    if (!admin?.permissions) return false;
    return admin.permissions.includes(permission);
  }, [admin]);

  const hasAnyPermission = useCallback((permissions) => {
    if (!admin?.permissions) return false;
    return permissions.some((p) => admin.permissions.includes(p));
  }, [admin]);

  const value = useMemo(() => ({
    admin,
    loading,
    login,
    logout,
    hasPermission,
    hasAnyPermission,
    permissions: admin?.permissions || [],
    role: admin?.role || null,
  }), [admin, loading, login, logout, hasPermission, hasAnyPermission]);

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
