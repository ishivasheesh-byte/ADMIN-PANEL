import { createContext, useContext, useState, useEffect, useCallback, useMemo, useRef } from 'react';
import api, { refreshAuthToken, setAccessToken } from '../lib/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [admin, setAdmin] = useState(null);
  const [loading, setLoading] = useState(true);
  const abortControllerRef = useRef(null);

  useEffect(() => {
    const controller = new AbortController();
    abortControllerRef.current = controller;
    // Remove refresh tokens persisted by older builds; refresh credentials now
    // remain exclusively in the HttpOnly cookie. Access tokens are memory-only.
    localStorage.removeItem('refreshToken');
    localStorage.removeItem('accessToken');

    async function initAuth() {
      try {
        await refreshAuthToken();
        if (controller.signal.aborted) return;
        const { data } = await api.get('/auth/me', { signal: controller.signal });
        if (!controller.signal.aborted) {
          setAdmin(data.data);
        }
      } catch {
        if (!controller.signal.aborted) {
          localStorage.removeItem('refreshToken');
          setAccessToken(null);
          setAdmin(null);
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    initAuth();

    return () => {
      controller.abort();
    };
  }, []);

  useEffect(() => {
    const handleLogout = () => {
      setAccessToken(null);
      localStorage.removeItem('refreshToken');
      setAdmin(null);
      setLoading(false);
    };
    window.addEventListener('auth:logout', handleLogout);
    return () => window.removeEventListener('auth:logout', handleLogout);
  }, []);

  const login = useCallback(async (email, password) => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    const { data } = await api.post('/auth/login', { email, password });
    setAccessToken(data.data.accessToken);
    setAdmin(data.data.admin);
    setLoading(false);
    return data.data;
  }, []);

  const logout = useCallback(async () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    try {
      await api.post('/auth/logout');
    } catch {
      // ignore — clear locally regardless
    }
    setAccessToken(null);
    localStorage.removeItem('refreshToken');
    setAdmin(null);
    setLoading(false);
  }, []);

  const hasPermission = useCallback((permission) => {
    if (!admin) return false;
    if (admin.role === 'super_admin' || admin.role === 'SUPER_ADMIN') return true;
    if (!admin.permissions) return false;
    return admin.permissions.includes(permission) || admin.permissions.includes('*');
  }, [admin]);

  const hasAnyPermission = useCallback((permissions) => {
    if (!admin) return false;
    if (admin.role === 'super_admin' || admin.role === 'SUPER_ADMIN') return true;
    if (!admin.permissions) return false;
    return admin.permissions.includes('*') || permissions.some((p) => admin.permissions.includes(p));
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
