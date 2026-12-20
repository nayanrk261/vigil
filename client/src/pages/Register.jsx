import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext.jsx';
import { Button, ErrorBox, inputClass } from '../components/ui.jsx';
import { showToast } from '../components/toast.js';
import useDocumentTitle from '../hooks/useDocumentTitle.js';

const COMMON_PASSWORDS = new Set([
  '12345678', '123456789', '1234567890', '11111111', '00000000', '12341234',
  'password', 'password1', 'password123', 'passw0rd', 'qwertyuiop', 'qwerty123',
  'qwerty1234', 'qwertyui', 'qwerty12', 'abc12345', 'abcdefgh', 'abcdefghij',
  'admin123', 'admin1234', 'administrator', 'welcome1', 'welcome123', 'welcome1234',
  'letmein', 'letmein1', 'letmein123', 'iloveyou', 'iloveyou1', 'sunshine',
  'princess', 'football', 'baseball', 'basketball', 'superman', 'batman123',
  'dragon123', 'monkey123', 'master123', 'shadow123', 'charlie123', 'donald123',
  'login123', 'freedom1', 'whatever1', 'trustno1', 'starwars', 'computer',
  'internet', 'secret123', 'changeme', 'changeme1', 'default123', 'test1234',
  'guest123', 'user1234', 'access123', 'zaq12wsx', '1q2w3e4r', '1q2w3e4r5t',
]);
const WEAK_ROOTS = [
  'password', 'passw0rd', 'qwerty', 'letmein', 'welcome', 'iloveyou', 'admin',
  'changeme', '123456', 'abcdef',
];
const KEYBOARD_SEQUENCES = ['qwertyuiop', 'asdfghjkl', '1234567890', 'abcdefghij'];
const SUBSTITUTIONS = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '@': 'a', '$': 's', '!': 'i' };

function passwordBase(value) {
  return value
    .toLowerCase()
    .replace(/[01345@$!]/g, (character) => SUBSTITUTIONS[character])
    .replace(/[^a-z]+$/g, '')
    .replace(/(.)\1+/g, '$1');
}

const COMMON_PASSWORD_BASES = new Set([...COMMON_PASSWORDS].map(passwordBase));
const WEAK_ROOT_BASES = WEAK_ROOTS.map(passwordBase);

function isCommonPassword(value) {
  const normalized = value.toLowerCase();
  const base = passwordBase(value);
  return COMMON_PASSWORDS.has(normalized)
    || COMMON_PASSWORD_BASES.has(base)
    || WEAK_ROOT_BASES.some((root) => base.startsWith(root))
    || new Set(normalized).size < 5
    || KEYBOARD_SEQUENCES.some(
      (sequence) => normalized.startsWith(sequence) || base.startsWith(sequence)
    );
}

function strengthOf(password, email) {
  if (!password) return null;
  if (password.length < 10) return { label: 'Too short', tone: 'text-red-600' };
  const normalized = password.toLowerCase();
  const normalizedEmail = email.trim().toLowerCase();
  const localPart = normalizedEmail.split('@')[0];
  const isPersonal = normalized === normalizedEmail
    || (localPart.length >= 4 && normalized.includes(localPart));
  const categories = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/]
    .filter((pattern) => pattern.test(password)).length;
  if (
    isCommonPassword(password)
    || isPersonal
    || categories < 3
  ) {
    return { label: 'Weak', tone: 'text-amber-600' };
  }
  return { label: 'Good', tone: 'text-green-600' };
}

export default function Register() {
  useDocumentTitle('Register');
  const { user, register } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const strength = strengthOf(password, email);

  if (user) return <Navigate to="/projects" replace />;

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      await register(email, password);
      showToast('Account created');
      navigate('/projects', { replace: true });
    } catch (err) {
      const passwordError = err.details?.find((detail) => detail.path === 'password');
      setError(passwordError?.message || err.message);
      showToast(passwordError?.message || err.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto mt-24 w-full max-w-sm rounded-lg border border-slate-200 bg-white p-6">
      <h1 className="mb-1 text-xl font-bold text-indigo-600">Vigil</h1>
      <p className="mb-5 text-sm text-slate-500">Create an account</p>
      <form onSubmit={handleSubmit} className="space-y-3">
        <ErrorBox message={error} />
        <label className="block text-sm font-medium text-slate-700">
          Email
          <input
            className={`${inputClass} mt-1`}
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            autoComplete="email"
            required
          />
        </label>
        <label className="block text-sm font-medium text-slate-700">
          Password
          <input
            className={`${inputClass} mt-1`}
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            minLength={10}
            maxLength={72}
            autoComplete="new-password"
            required
          />
        </label>
        <div className="flex items-center justify-between text-xs">
          <span className="text-slate-500">At least 10 characters. Avoid common passwords.</span>
          {strength && <span className={strength.tone} aria-live="polite">{strength.label}</span>}
        </div>
        <Button type="submit" className="w-full" disabled={busy}>
          {busy ? 'Creating...' : 'Register'}
        </Button>
      </form>
      <p className="mt-4 text-center text-sm text-slate-500">
        Already registered?{' '}
        <Link to="/login" className="text-indigo-600 hover:underline">
          Log in
        </Link>
      </p>
    </div>
  );
}
