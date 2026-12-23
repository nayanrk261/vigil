import { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext.jsx';
import { Button, ErrorBox, inputClass } from '../components/ui.jsx';
import AuthLayout from '../components/AuthLayout.jsx';
import useDocumentTitle from '../hooks/useDocumentTitle.js';

export default function Login() {
  useDocumentTitle('Log in');
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const destination = location.state?.from?.pathname || '/projects';
  if (user) return <Navigate to={destination} replace />;

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      await login(email, password);
      navigate(destination, { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthLayout title="Sign in">
      <form onSubmit={handleSubmit} className="space-y-4">
        <label htmlFor="login-email" className="block text-[13px] font-medium text-text">
          Email
          <input
            id="login-email"
            name="email"
            className={`${inputClass} mt-1.5 h-11 rounded-lg text-[15px]`}
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            autoComplete="email"
            required
          />
        </label>
        <label htmlFor="login-password" className="block text-[13px] font-medium text-text">
          Password
          <span className="relative mt-1.5 block"><input
            id="login-password"
            name="password"
            className={`${inputClass} h-11 rounded-lg pr-11 text-[15px]`}
            type={showPassword ? 'text' : 'password'}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete="current-password"
            required
          /><button type="button" onClick={() => setShowPassword((value) => !value)} aria-pressed={showPassword} aria-label={showPassword ? 'Hide password' : 'Show password'} className="absolute inset-y-0 right-0 inline-flex w-11 items-center justify-center rounded-r-lg text-muted hover:text-text">{showPassword ? <EyeOff size={17}/> : <Eye size={17}/>}</button></span>
        </label>
        <ErrorBox message={error} />
        <Button type="submit" className="h-11 w-full rounded-lg" disabled={busy}>
          {busy && <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" aria-hidden="true"/>}{busy ? 'Signing in...' : 'Sign in'}
        </Button>
      </form>
      <p className="mt-4 text-center text-sm text-muted">
        New to Vigil?{' '}
        <Link to="/register" className="text-accent hover:underline">
          Create account
        </Link>
      </p>
    </AuthLayout>
  );
}
