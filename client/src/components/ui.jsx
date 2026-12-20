export const inputClass =
  'w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500';

export function Spinner({ label = 'Loading...' }) {
  return <div className="p-8 text-center text-sm text-slate-500">{label}</div>;
}

export function Skeleton({ rows = 3 }) {
  return (
    <div className="animate-pulse space-y-3" aria-label="Loading">
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="h-16 rounded-md bg-slate-200" />
      ))}
    </div>
  );
}

export function ErrorBox({ message }) {
  if (!message) return null;
  return (
    <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
      {message}
    </div>
  );
}

export function EmptyState({ children }) {
  return <div className="p-6 text-center text-sm text-slate-500">{children}</div>;
}

export function Card({ title, action, children, className = '', ...props }) {
  return (
    <section className={`rounded-lg border border-slate-200 bg-white ${className}`} {...props}>
      {(title || action) && (
        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
          <h2 className="text-sm font-semibold text-slate-700">{title}</h2>
          {action}
        </div>
      )}
      <div className="p-4">{children}</div>
    </section>
  );
}

const buttonStyles = {
  primary: 'bg-indigo-600 text-white hover:bg-indigo-700',
  secondary: 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50',
  danger: 'bg-red-600 text-white hover:bg-red-700',
};

export function Button({ variant = 'primary', className = '', ...props }) {
  return (
    <button
      className={`rounded-md px-3 py-2 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-50 ${buttonStyles[variant]} ${className}`}
      {...props}
    />
  );
}

const toneStyles = {
  green: 'bg-green-100 text-green-800',
  red: 'bg-red-100 text-red-800',
  amber: 'bg-amber-100 text-amber-800',
  blue: 'bg-blue-100 text-blue-800',
  slate: 'bg-slate-100 text-slate-700',
};

const valueTone = {
  up: 'green',
  resolved: 'green',
  sent: 'green',
  minor: 'slate',
  down: 'red',
  open: 'red',
  critical: 'red',
  failed: 'red',
  acknowledged: 'amber',
  major: 'amber',
  monitoring: 'blue',
  unknown: 'slate',
};

export function Badge({ value, tone }) {
  const color = toneStyles[tone || valueTone[value] || 'slate'];
  return (
    <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${color}`}>
      {value}
    </span>
  );
}

export function formatDate(value) {
  if (!value) return '-';
  return new Date(value).toLocaleString();
}

export function timeAgo(value) {
  if (!value) return '-';
  const seconds = Math.max(0, Math.round((Date.now() - new Date(value).getTime()) / 1000));
  if (seconds < 60) return `${seconds}s ago`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  return `${Math.floor(seconds / 86400)}d ago`;
}

export function RelativeTime({ value, empty = '-' }) {
  if (!value) return empty;
  return (
    <time dateTime={new Date(value).toISOString()} title={formatDate(value)}>
      {timeAgo(value)}
    </time>
  );
}
