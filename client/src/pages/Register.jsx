import { useState } from 'react';
import { Check, Circle, Eye, EyeOff } from 'lucide-react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext.jsx';
import { Button, ErrorBox, inputClass } from '../components/ui.jsx';
import AuthLayout from '../components/AuthLayout.jsx';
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
  if (password.length < 10) return { label: 'Too short', tone: 'text-danger' };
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
    return { label: 'Weak', tone: 'text-warning' };
  }
  return { label: 'Good', tone: 'text-success' };
}

function isPersonalPassword(password, email) {
  const normalized = password.toLowerCase();
  const normalizedEmail = email.trim().toLowerCase();
  const localPart = normalizedEmail.split('@')[0];
  return Boolean(normalizedEmail) && (normalized === normalizedEmail
    || (localPart.length >= 4 && normalized.includes(localPart)));
}

function ChecklistItem({ done, children }) {
  return <li className={`flex items-center gap-1.5 ${done ? 'text-success' : 'text-muted'}`}>{done ? <Check size={13}/> : <Circle size={11}/>}<span>{children}</span></li>;
}

export default function Register() {
  useDocumentTitle('Register');
  const { user, register } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const strength = strengthOf(password, email);
  const checklist = {
    length: password.length >= 10,
    common: Boolean(password) && !isCommonPassword(password),
    personal: Boolean(password) && !isPersonalPassword(password, email),
  };

  if (user) return <Navigate to="/projects" replace />;

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      await register(email, password);
      navigate('/projects', { replace: true });
    } catch (err) {
      const passwordError = err.details?.find((detail) => detail.path === 'password');
      setError(passwordError?.message || err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthLayout title="Create your account">
      <form onSubmit={handleSubmit} className="space-y-4">
        <label htmlFor="register-email" className="block text-[13px] font-medium text-text">
          Email
          <input
            id="register-email"
            name="email"
            className={`${inputClass} mt-1.5 h-11 rounded-lg text-[15px]`}
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            autoComplete="email"
            required
          />
        </label>
        <label htmlFor="register-password" className="block text-[13px] font-medium text-text">
          Password
          <span className="relative mt-1.5 block"><input
            id="register-password"
            name="password"
            className={`${inputClass} h-11 rounded-lg pr-11 text-[15px]`}
            type={showPassword ? 'text' : 'password'}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            minLength={10}
            maxLength={72}
            autoComplete="new-password"
            required
          /><button type="button" onClick={() => setShowPassword((value) => !value)} aria-pressed={showPassword} aria-label={showPassword ? 'Hide password' : 'Show password'} className="absolute inset-y-0 right-0 inline-flex w-11 items-center justify-center rounded-r-lg text-muted hover:text-text">{showPassword ? <EyeOff size={17}/> : <Eye size={17}/>}</button></span>
        </label>
        <div className="flex items-center justify-between text-xs">
          <span className="text-muted">At least 10 characters. Avoid common passwords.</span>
          {strength && <span className={strength.tone} aria-live="polite">{strength.label}</span>}
        </div>
        <ul className="grid gap-1 text-xs" aria-live="polite">
          <ChecklistItem done={checklist.length}>10+ characters</ChecklistItem>
          <ChecklistItem done={checklist.common}>Not a common password</ChecklistItem>
          <ChecklistItem done={checklist.personal}>Not your email</ChecklistItem>
        </ul>
        <ErrorBox message={error} />
        <Button type="submit" className="h-11 w-full rounded-lg" disabled={busy}>
          {busy && <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" aria-hidden="true"/>}{busy ? 'Creating...' : 'Create account'}
        </Button>
      </form>
      <p className="mt-4 text-center text-sm text-muted">
        Already have an account?{' '}
        <Link to="/login" className="text-accent hover:underline">
          Sign in
        </Link>
      </p>
    </AuthLayout>
  );
}
