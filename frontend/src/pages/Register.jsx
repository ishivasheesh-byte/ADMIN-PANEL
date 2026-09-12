import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import Icon from '../components/Icon';

export default function Register() {
  const { register, admin } = useAuth();
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (admin) navigate('/', { replace: true });
  }, [admin, navigate]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }

    setSubmitting(true);
    try {
      await register({ name, email, password });
      navigate('/');
    } catch (err) {
      setError(err.response?.data?.message || 'Registration failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-background px-4 py-10">
      <div className="pointer-events-none absolute -left-32 -top-32 h-80 w-80 rounded-full bg-blue-600/20 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-40 -right-24 h-96 w-96 rounded-full bg-pink-600/15 blur-3xl" />
      <div className="relative w-full max-w-[430px]">
        {/* Header */}
        <div className="mb-8 text-center">
          <div className="brand-gradient mx-auto mb-5 flex h-16 w-16 rounded-2xl p-[3px] shadow-card">
            <img src="/torkk-brand-logo.jpg" alt="Torkk" className="h-full w-full rounded-[13px] object-cover" />
          </div>
          <p className="brand-gradient-text mb-2 text-[11px] font-bold uppercase tracking-[0.18em]">Operations workspace</p>
          <h1 className="text-3xl font-semibold tracking-tight text-on-surface">Create account</h1>
          <p className="mt-2 text-sm text-secondary">Join Torkk Administration Team</p>
        </div>

        {/* Card */}
        <div className="app-card p-6 sm:p-8">
          {error && (
            <div className="mb-5 flex items-center gap-2 rounded-xl border border-error/20 bg-error-container p-3">
              <Icon name="error" className="text-error" size={18} />
              <p className="text-sm text-on-error-container">{error}</p>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="mb-2 block text-xs font-semibold text-on-surface">Full Name</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                placeholder="Jane Doe"
                className="app-input w-full px-3.5 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="mb-2 block text-xs font-semibold text-on-surface">Email Address</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                placeholder="admin@torkk.com"
                className="app-input w-full px-3.5 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="mb-2 block text-xs font-semibold text-on-surface">Password</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={8}
                placeholder="Min. 8 characters"
                className="app-input w-full px-3.5 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="mb-2 block text-xs font-semibold text-on-surface">Confirm Password</label>
              <input
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
                placeholder="Re-enter password"
                className="app-input w-full px-3.5 py-2.5 text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="app-button app-button-primary flex w-full items-center justify-center gap-2 py-2.5 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting && <div className="w-4 h-4 border-2 border-on-primary border-t-transparent rounded-full animate-spin" />}
              Create Account
            </button>
          </form>
        </div>

        <p className="text-center text-body-sm text-secondary mt-6">
          Already have an account?{' '}
          <Link to="/login" className="text-primary font-bold hover:underline">Sign in</Link>
        </p>
      </div>
    </div>
  );
}
