export const inputClass = 'h-9 w-full rounded-md border border-border bg-surface px-3 text-sm text-text outline-none transition placeholder:text-muted/70 focus:border-accent focus:ring-2 focus:ring-accent/25 focus:ring-offset-1 focus:ring-offset-background aria-[invalid=true]:border-danger aria-[invalid=true]:ring-2 aria-[invalid=true]:ring-danger/20 disabled:cursor-not-allowed disabled:bg-surface-2 disabled:text-muted';

export function Spinner({ label = 'Loading...' }) { return <div className="flex items-center justify-center gap-2 p-10 text-sm text-muted" role="status"><span className="h-4 w-4 animate-spin rounded-full border-2 border-border border-t-accent"/>{label}</div>; }
export function Skeleton({ rows = 3, className = '' }) { return <div className={`animate-pulse space-y-2 ${className}`} aria-label="Loading" role="status">{Array.from({ length: rows }, (_, index) => <div key={index} className="h-11 rounded-lg bg-surface-2"/>)}</div>; }
export function ErrorBox({ message }) { if (!message) return null; return <div className="rounded-md border border-danger/35 bg-surface px-3 py-2 text-sm text-danger" role="alert">{message}</div>; }
export function EmptyState({ children, action }) { return <div className="flex min-h-28 flex-col items-center justify-center gap-3 px-4 py-7 text-center text-sm text-muted"><div>{children}</div>{action}</div>; }
export function Card({ title, action, children, className = '', bodyClassName = 'p-4', ...props }) { return <section className={`overflow-hidden rounded-lg border border-border bg-surface ${className}`} {...props}>{(title || action) && <div className="flex min-h-11 items-center justify-between gap-4 border-b border-border px-4 py-2"><h2 className="text-[15px] font-semibold text-text">{title}</h2>{action}</div>}<div className={bodyClassName}>{children}</div></section>; }

const buttonStyles = { primary: 'primary-button border border-accent bg-accent text-white', secondary: 'border border-border bg-surface text-text hover:bg-surface-2', ghost: 'border border-transparent text-muted hover:bg-surface-2 hover:text-text', danger: 'border border-[var(--danger-solid)] bg-[var(--danger-solid)] text-white hover:brightness-110' };
export function Button({ variant = 'primary', className = '', children, ...props }) { return <button className={`inline-flex h-8 items-center justify-center gap-1.5 rounded-md px-3 text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-55 ${buttonStyles[variant]} ${className}`} {...props}>{children}</button>; }

const roleValues = new Set(['admin', 'developer', 'lead']);
const toneByValue = { up: 'success', resolved: 'success', sent: 'success', active: 'success', down: 'danger', open: 'danger', critical: 'danger', failed: 'danger', reopened: 'danger', acknowledged: 'warning', major: 'warning', monitoring: 'info', paused: 'muted', unknown: 'muted', disabled: 'muted', minor: 'muted', demo: 'accent' };
const dotClass = { success: 'bg-success', danger: 'bg-danger', warning: 'bg-warning', info: 'bg-info', accent: 'bg-accent', muted: 'bg-muted' };
export function Badge({ value, tone, className = '' }) {
  const normalized = String(value ?? '').toLowerCase();
  if (roleValues.has(normalized)) return <span className={`inline-flex h-5 items-center rounded border border-border px-1.5 text-[11px] font-medium capitalize text-muted ${className}`}>{value}</span>;
  const resolvedTone = tone === 'green' ? 'success' : tone === 'red' ? 'danger' : tone === 'amber' ? 'warning' : tone === 'blue' ? 'info' : tone === 'indigo' ? 'accent' : toneByValue[normalized] || 'muted';
  return <span className={`inline-flex h-5 items-center gap-1.5 whitespace-nowrap text-xs capitalize text-muted ${className}`}><span className={`h-1.5 w-1.5 rounded-full ${dotClass[resolvedTone]}`}/>{value}</span>;
}

export function formatDate(value) { if (!value) return '-'; return new Date(value).toLocaleString(); }
export function timeAgo(value) { if (!value) return '-'; const seconds = Math.max(0, Math.round((Date.now() - new Date(value).getTime()) / 1000)); if (seconds < 60) return `${seconds} s ago`; if (seconds < 3600) return `${Math.floor(seconds / 60)} min ago`; if (seconds < 86400) return `${Math.floor(seconds / 3600)} h ago`; return `${Math.floor(seconds / 86400)} d ago`; }
export function RelativeTime({ value, empty = '-', className = '' }) { if (!value) return empty; return <time className={className} dateTime={new Date(value).toISOString()} title={formatDate(value)}>{timeAgo(value)}</time>; }
