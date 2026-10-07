import axios from 'axios';

// Central API base URL resolution.
// - Prefer the explicit build-time variable VITE_API_URL (set on the deploy platform).
// - In development, fall back to the local admin backend.
// - In production, NEVER fall back to localhost. If VITE_API_URL is not set, fall
//   back to the same origin (works when the API is served behind a reverse proxy).
export const API_BASE_URL =
  import.meta.env.VITE_API_URL ||
  (import.meta.env.DEV ? 'http://localhost:5000/api' : `${window.location.origin}/api`);

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15000,
  headers: { 'Content-Type': 'application/json' },
  withCredentials: true,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('accessToken');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

let refreshPromise = null;

export function refreshAuthToken() {
  if (!refreshPromise) {
    const storedRefreshToken = localStorage.getItem('refreshToken');
    refreshPromise = axios
      .post(
        `${API_BASE_URL}/auth/refresh`,
        { refreshToken: storedRefreshToken || undefined },
        { withCredentials: true }
      )
      .then(({ data }) => {
        const newToken = data.data.accessToken;
        localStorage.setItem('accessToken', newToken);
        if (data.data.refreshToken) {
          localStorage.setItem('refreshToken', data.data.refreshToken);
        }
        return newToken;
      })
      .catch((err) => {
        localStorage.removeItem('accessToken');
        localStorage.removeItem('refreshToken');
        window.dispatchEvent(new CustomEvent('auth:logout'));
        throw err;
      })
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

api.interceptors.response.use(
  (res) => res,
  async (err) => {
    const originalRequest = err.config;
    if (!originalRequest) return Promise.reject(err);

    const isAuthRoute =
      originalRequest.url?.includes('/auth/login') ||
      originalRequest.url?.includes('/auth/refresh');

    if (err.response?.status === 401 && !isAuthRoute && !originalRequest._retry) {
      originalRequest._retry = true;

      const currentToken = localStorage.getItem('accessToken');
      const authHeader = originalRequest.headers?.Authorization || originalRequest.headers?.authorization;
      const requestToken = authHeader ? authHeader.replace(/^Bearer\s+/i, '') : null;

      // If token in localStorage changed while request was in-flight, retry with currentToken directly
      if (currentToken && requestToken && currentToken !== requestToken) {
        originalRequest.headers.Authorization = `Bearer ${currentToken}`;
        return api(originalRequest);
      }

      try {
        const newToken = await refreshAuthToken();
        originalRequest.headers.Authorization = `Bearer ${newToken}`;
        return api(originalRequest);
      } catch (refreshErr) {
        return Promise.reject(refreshErr);
      }
    }

    return Promise.reject(err);
  }
);

export default api;
