import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import Icon from '../components/Icon';

export default function Login() {
  const { login, admin, loading } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  useEffect(() => {
    if (admin) navigate(admin.role === 'support_executive' ? '/support' : '/', { replace: true });
  }, [admin, navigate]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const result = await login(email, password);
      navigate(result.admin?.role === 'support_executive' ? '/support' : '/', { replace: true });
    } catch (err) {
      setError(err.response?.data?.message || 'Login failed. Check your credentials.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-background px-4 py-10">
      <div className="pointer-events-none absolute -left-32 -top-32 h-80 w-80 rounded-full bg-blue-600/20 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-40 -right-24 h-96 w-96 rounded-full bg-pink-600/15 blur-3xl" />
      <div className="relative w-full max-w-[430px]">
        <div className="mb-8 text-center">
          <div className="brand-gradient mx-auto mb-5 flex h-16 w-16 rounded-2xl p-[3px] shadow-card">
            <img src="/torkk-brand-logo.webp" alt="Torkk" className="h-full w-full rounded-[13px] object-cover" />
          </div>
          <p className="brand-gradient-text mb-2 text-[11px] font-bold uppercase tracking-[0.18em]">Operations workspace</p>
          <h1 className="text-3xl font-semibold tracking-tight text-on-surface">Welcome back</h1>
          
        </div>

        <div className="app-card p-6 sm:p-8">
          {/* Error */}
          {error && (
            <div className="mb-5 flex items-center gap-2 rounded-xl border border-error/20 bg-error-container p-3">
              <Icon name="error" className="text-error" size={18} />
              <p className="text-sm text-on-error-container">{error}</p>
            </div>
          )}

          {/* Form */}
          <form onSubmit={handleSubmit} className="space-y-4">
            {loading && (
              <div className="mb-4 flex items-center justify-center gap-2 rounded-xl bg-surface-container-low p-3">
                <div className="h-4 w-4 animate-spin rounded-full border-2 border-primary border-t-transparent" />
                <p className="text-sm text-on-surface-variant">Checking existing session…</p>
              </div>
            )}
            <div>
              <label className="mb-2 block text-sm font-semibold text-on-surface">Email address</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                placeholder="Enter your email"
                className="app-input w-full px-4 py-3 text-base"
              />
            </div>
            <div>
              <label className="mb-2 block text-sm font-semibold text-on-surface">Password</label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  placeholder="Enter your password"
                  className="app-input w-full px-4 py-3 pr-11 text-base"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-secondary hover:text-on-surface transition-colors"
                >
                  <Icon name={showPassword ? 'visibility_off' : 'visibility'} className="text-[22px]" />
                </button>
              </div>
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="app-btn-primary flex w-full items-center justify-center gap-2 min-h-[48px] py-3 rounded-xl text-base font-bold shadow-soft hover:brightness-105 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer transition-all"
            >
              {submitting && <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />}
              Sign In
            </button>
          </form>


        </div>

        {/* Footer */}
        <p className="text-center text-body-sm text-secondary mt-6">
          &copy; {new Date().getFullYear()} Torkk. All rights reserved.
        </p>
      </div>
    </div>
  );
}
