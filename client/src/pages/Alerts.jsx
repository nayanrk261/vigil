import { useCallback, useEffect, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { createAlertRule, deleteAlertRule, idOf, listAlertRules, updateAlertRule } from '../api/index.js';
import { useAuth } from '../auth/AuthContext.jsx';
import { Badge, Button, Card, EmptyState, ErrorBox, Skeleton, inputClass } from '../components/ui.jsx';
import { showToast } from '../components/toast.js';
import useDocumentTitle from '../hooks/useDocumentTitle.js';

const EVENTS = ['opened', 'reopened', 'resolved'];
const SEVERITIES = ['minor', 'major', 'critical'];

export default function Alerts() {
  useDocumentTitle('Alerts');
  const { projectId, role } = useOutletContext();
  const { user } = useAuth();
  const isAdmin = role === 'admin';
  const [rules, setRules] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ channel: 'webhook', target: '', minSeverity: 'minor', events: ['opened', 'reopened', 'resolved'] });

  const load = useCallback(async () => {
    try { setRules(await listAlertRules(projectId)); }
    catch (err) { setError(err.message); }
  }, [projectId]);
  useEffect(() => { load(); }, [load]);

  async function run(action, successMessage) {
    setError(''); setBusy(true);
    try { await action(); await load(); if (successMessage) showToast(successMessage); }
    catch (err) { setError(err.message); showToast(err.message, 'error'); }
    finally { setBusy(false); }
  }

  function toggleEvent(name) {
    setForm((current) => ({ ...current, events: current.events.includes(name) ? current.events.filter((value) => value !== name) : [...current.events, name] }));
  }

  async function handleCreate(event) {
    event.preventDefault();
    await run(async () => {
      await createAlertRule(projectId, { channel: form.channel, target: form.target, minSeverity: form.minSeverity, events: form.events });
      setForm((current) => ({ ...current, target: '' }));
    }, 'Alert rule created');
  }

  return <div className="space-y-4">
    <ErrorBox message={error}/>
    <Card title="New rule" id="new-alert-rule">
      <form onSubmit={handleCreate} className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="text-xs font-medium text-muted">Channel<select className={`${inputClass} mt-1`} value={form.channel} onChange={(event) => setForm({ ...form, channel: event.target.value })}><option value="webhook">webhook</option><option value="email">email</option></select></label>
          <label className="text-xs font-medium text-muted sm:col-span-2">Target {form.channel === 'email' && '(optional)'}<input className={`${inputClass} mt-1`} placeholder={form.channel === 'webhook' ? 'https://your-webhook-url' : 'you@example.com'} value={form.target} onChange={(event) => setForm({ ...form, target: event.target.value })} required={form.channel === 'webhook'}/></label>
        </div>
        <div className="flex flex-wrap items-center gap-4 text-sm"><label className="text-xs font-medium text-muted">Minimum severity<select className={`${inputClass} mt-1 w-40`} value={form.minSeverity} onChange={(event) => setForm({ ...form, minSeverity: event.target.value })}>{SEVERITIES.map((value) => <option key={value}>{value}</option>)}</select></label><fieldset className="flex flex-wrap gap-3"><legend className="mb-1 text-xs font-medium text-muted">Events</legend>{EVENTS.map((name) => <label key={name} className="flex items-center gap-1.5 text-sm"><input type="checkbox" checked={form.events.includes(name)} onChange={() => toggleEvent(name)}/>{name}</label>)}</fieldset></div>
        <div className="flex justify-end"><Button type="submit" className="h-9" disabled={busy || form.events.length === 0}>Create rule</Button></div>
      </form>
    </Card>

    {rules === null ? <Skeleton rows={3}/> : rules.length === 0 ? <EmptyState action={<a href="#new-alert-rule" className="inline-flex h-8 items-center rounded-md border border-border px-3 text-xs font-medium text-text hover:bg-surface-2">Create rule</a>}>No alert rules yet</EmptyState> : <div className="overflow-x-auto rounded-lg border border-border bg-surface"><table className="w-full min-w-[760px] text-left text-sm"><thead className="border-b border-border text-xs text-muted"><tr><th className="px-3 py-2 font-medium">Channel and target</th><th className="px-3 py-2 font-medium">Events</th><th className="px-3 py-2 font-medium">Severity</th><th className="px-3 py-2 font-medium">Status</th><th className="px-3 py-2 text-right font-medium">Actions</th></tr></thead><tbody>{rules.map((rule) => {
      const enabled = rule.enabled ?? rule.active ?? true;
      const canManage = isAdmin || idOf(rule.user) === user?.id;
      return <tr key={rule.id} className="h-11 border-b border-border hover:bg-surface-2"><td className="px-3"><span className="font-medium">{rule.channel}</span><span className="mx-1.5 text-muted">·</span><span className="break-all font-mono text-xs text-muted">{rule.target || 'rule owner email'}</span></td><td className="px-3 text-muted">{(rule.events || []).join(', ')}</td><td className="px-3"><Badge value={rule.minSeverity ?? 'minor'}/></td><td className="px-3"><Badge value={enabled ? 'active' : 'disabled'}/></td><td className="px-3">{canManage && <div className="flex justify-end gap-1"><Button variant="ghost" disabled={busy} onClick={() => run(() => updateAlertRule(projectId, rule.id, { enabled: !enabled }), enabled ? 'Alert rule disabled' : 'Alert rule enabled')}>{enabled ? 'Disable' : 'Enable'}</Button><Button variant="ghost" disabled={busy} onClick={() => { if (window.confirm('Delete this rule?')) run(() => deleteAlertRule(projectId, rule.id), 'Alert rule deleted'); }}>Delete</Button></div>}</td></tr>;
    })}</tbody></table></div>}
  </div>;
}
