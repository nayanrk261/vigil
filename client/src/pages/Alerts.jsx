import { PageHeading, PanelToggle } from '../components/ProjectPage.jsx';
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
  const [expanded, setExpanded] = useState(null);
  const openForm = expanded ?? (rules?.length === 0);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ target: '', minSeverity: 'minor', events: ['opened', 'reopened', 'resolved'] });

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
      await createAlertRule(projectId, { channel: 'webhook', target: form.target.trim(), minSeverity: form.minSeverity, events: form.events });
      setExpanded(null);
      setForm((current) => ({ ...current, target: '' }));
    }, 'Alert rule created');
  }

  return <div className="space-y-4">
    <PageHeading title="Alerts" description="Choose which incident events trigger a notification.">
      <PanelToggle label="New rule" open={openForm} onChange={setExpanded} controls="new-alert-rule"/>
    </PageHeading>
    <ErrorBox message={error}/>
    {openForm && <Card title="New rule" id="new-alert-rule">
      <p className="mb-4 text-sm text-muted">Choose a destination, then select the events and severity to send.</p>
      <form onSubmit={handleCreate} className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="text-xs font-medium text-muted">Channel
            <select className={`${inputClass} mt-1`} defaultValue="webhook">
              <option value="webhook">Webhook</option>
              <option value="email" disabled>Email (coming soon)</option>
            </select>
            <span className="mt-2 block text-sm font-normal">Vigil sends a POST request to this URL when an incident opens, reopens or resolves.</span>
          </label>
          <label className="text-xs font-medium text-muted sm:col-span-2">Target
            <input className={`${inputClass} mt-1`} type="url" required placeholder="https://your-webhook-url"
              value={form.target} onChange={(event) => setForm({ ...form, target: event.target.value })}/>
          </label>
        </div>
        <div className="flex flex-wrap items-center gap-4 text-sm"><label className="text-xs font-medium text-muted">Minimum severity<select className={`${inputClass} mt-1 w-40`} value={form.minSeverity} onChange={(event) => setForm({ ...form, minSeverity: event.target.value })}>{SEVERITIES.map((value) => <option key={value} value={value}>{value[0].toUpperCase() + value.slice(1)}</option>)}</select></label><fieldset className="flex flex-wrap gap-3"><legend className="mb-1 text-xs font-medium text-muted">Events</legend>{EVENTS.map((name) => <label key={name} className="flex items-center gap-1.5 text-sm"><input type="checkbox" checked={form.events.includes(name)} onChange={() => toggleEvent(name)}/>{name[0].toUpperCase() + name.slice(1)}</label>)}</fieldset></div>
        <div className="flex justify-end"><Button type="submit" className="h-9" disabled={busy || form.events.length === 0}>Create rule</Button></div>
      </form>
    </Card>}

    {rules === null ? <Skeleton rows={3}/> : rules.length === 0 ? !openForm && <Card><EmptyState>No rules yet. Create a rule to receive incident notifications.</EmptyState></Card> : <div className="data-panel"><table className="data-table alerts-table"><thead className="border-b border-border text-xs text-muted"><tr><th className="px-3 py-2 font-medium">Channel and target</th><th className="px-3 py-2 font-medium">Events</th><th className="px-3 py-2 font-medium">Minimum severity</th><th className="px-3 py-2 font-medium">Status</th><th className="px-3 py-2 text-right font-medium">Actions</th></tr></thead><tbody>{rules.map((rule) => {
      const enabled = rule.enabled ?? rule.active ?? true;
      const canManage = isAdmin || idOf(rule.user) === user?.id;
      return <tr key={rule.id} className="h-11 border-b border-border hover:bg-surface-2"><td className="px-3"><div className="font-medium capitalize">{rule.channel}</div><span className="break-all text-sm text-muted">{rule.target || 'rule owner email'}</span></td><td data-label="Events">{(rule.events || []).join(', ')}</td><td data-label="Minimum severity"><Badge value={rule.minSeverity ?? 'minor'}/></td><td data-label="Status"><Badge value={enabled ? 'active' : 'disabled'}/></td><td className="px-3">{canManage && <div className="row-actions"><Button variant="ghost" disabled={busy} onClick={() => run(() => updateAlertRule(projectId, rule.id, { enabled: !enabled }), enabled ? 'Alert rule disabled' : 'Alert rule enabled')}>{enabled ? 'Disable' : 'Enable'}</Button><Button variant="ghost" disabled={busy} onClick={() => { if (window.confirm('Delete this rule?')) run(() => deleteAlertRule(projectId, rule.id), 'Alert rule deleted'); }}>Delete</Button></div>}</td></tr>;
    })}</tbody></table></div>}
  </div>;
}
