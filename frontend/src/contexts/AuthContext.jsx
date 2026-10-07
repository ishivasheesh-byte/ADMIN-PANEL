import { createContext, useContext, useState, useEffect, useCallback, useMemo, useRef } from 'react';
import api, { refreshAuthToken } from '../lib/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [admin, setAdmin] = useState(null);
  const [loading, setLoading] = useState(true);
  const abortControllerRef = useRef(null);

  useEffect(() => {
    const controller = new AbortController();
    abortControllerRef.current = controller;

    async function initAuth() {
      const token = localStorage.getItem('accessToken');
      if (token) {
        try {
          const { data } = await api.get('/auth/me', { signal: controller.signal });
          if (!controller.signal.aborted) {
            setAdmin(data.data);
            setLoading(false);
            return;
          }
        } catch {
          if (controller.signal.aborted) return;
        }
      }

      // Try silent session restoration via refresh cookie
      try {
        await refreshAuthToken();
        if (controller.signal.aborted) return;
        const { data } = await api.get('/auth/me', { signal: controller.signal });
        if (!controller.signal.aborted) {
          setAdmin(data.data);
        }
      } catch {
        if (!controller.signal.aborted) {
          localStorage.removeItem('accessToken');
          localStorage.removeItem('refreshToken');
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
      localStorage.removeItem('accessToken');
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
    localStorage.setItem('accessToken', data.data.accessToken);
    if (data.data.refreshToken) {
      localStorage.setItem('refreshToken', data.data.refreshToken);
    }
    setAdmin(data.data.admin);
    setLoading(false);
    return data.data;
  }, []);

  const logout = useCallback(async () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    const refreshToken = localStorage.getItem('refreshToken');
    try {
      await api.post('/auth/logout', { refreshToken });
    } catch {
      // ignore — clear locally regardless
    }
    localStorage.removeItem('accessToken');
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
