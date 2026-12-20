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
  const [form, setForm] = useState({
    channel: 'webhook',
    target: '',
    minSeverity: 'minor',
    events: ['opened', 'reopened', 'resolved'],
  });

  const load = useCallback(async () => {
    try {
      setRules(await listAlertRules(projectId));
    } catch (err) {
      setError(err.message);
    }
  }, [projectId]);

  useEffect(() => {
    load();
  }, [load]);

  async function run(action, successMessage) {
    setError('');
    setBusy(true);
    try {
      await action();
      await load();
      if (successMessage) showToast(successMessage);
    } catch (err) {
      setError(err.message);
      showToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  function toggleEvent(name) {
    setForm((current) => ({
      ...current,
      events: current.events.includes(name)
        ? current.events.filter((value) => value !== name)
        : [...current.events, name],
    }));
  }

  async function handleCreate(event) {
    event.preventDefault();
    await run(async () => {
      await createAlertRule(projectId, {
        channel: form.channel,
        target: form.target,
        minSeverity: form.minSeverity,
        events: form.events,
      });
      setForm((current) => ({ ...current, target: '' }));
    }, 'Alert rule created');
  }

  return (
    <div className="space-y-5">
      <h2 className="text-lg font-semibold">Alert rules</h2>
      <p className="text-sm text-slate-500">Notify webhooks or email recipients when incident states change.</p>
      <ErrorBox message={error} />

      <>
        <Card title="New rule" className="scroll-mt-4" id="new-alert-rule">
          <form onSubmit={handleCreate} className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-3">
              <label className="text-sm font-medium text-slate-700">
                Channel
              <select
                className={`${inputClass} mt-1`}
                value={form.channel}
                onChange={(event) => setForm({ ...form, channel: event.target.value })}
              >
                <option value="webhook">webhook</option>
                <option value="email">email</option>
              </select>
              </label>
              <label className="text-sm font-medium text-slate-700 sm:col-span-2">
                Target {form.channel === 'email' && '(optional)'}
              <input
                className={`${inputClass} mt-1`}
                placeholder={form.channel === 'webhook' ? 'https://your-webhook-url' : 'you@example.com'}
                value={form.target}
                onChange={(event) => setForm({ ...form, target: event.target.value })}
                required={form.channel === 'webhook'}
              />
              </label>
            </div>
            <div className="flex flex-wrap items-center gap-4 text-sm">
              <label className="flex items-center gap-2">
                Min severity
                <select
                  className="rounded-md border border-slate-300 bg-white px-2 py-1"
                  value={form.minSeverity}
                  onChange={(event) => setForm({ ...form, minSeverity: event.target.value })}
                >
                  {SEVERITIES.map((value) => (
                    <option key={value}>{value}</option>
                  ))}
                </select>
              </label>
              {EVENTS.map((name) => (
                <label key={name} className="flex items-center gap-1">
                  <input
                    type="checkbox"
                    checked={form.events.includes(name)}
                    onChange={() => toggleEvent(name)}
                  />
                  {name}
                </label>
              ))}
            </div>
            <Button type="submit" disabled={busy || form.events.length === 0}>
              Create rule
            </Button>
          </form>
        </Card>
      </>

      {rules === null ? (
        <Skeleton rows={3} />
      ) : rules.length === 0 ? (
        <Card>
          <EmptyState>
            No alert rules yet. Use the New rule form above to create one.
          </EmptyState>
        </Card>
      ) : (
        <div className="space-y-3">
          {rules.map((rule) => {
            const enabled = rule.enabled ?? rule.active ?? true;
            const canManage = isAdmin || idOf(rule.user) === user?.id;
            return (
              <Card key={rule.id}>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="max-w-2xl break-all font-semibold">
                        {rule.channel} → {rule.target || 'rule owner email'}
                      </h3>
                      <Badge value={enabled ? 'active' : 'disabled'} tone={enabled ? 'green' : 'slate'} />
                    </div>
                    <p className="text-xs text-slate-400">
                      min severity {rule.minSeverity ?? 'minor'} · {(rule.events || []).join(', ')}
                    </p>
                  </div>
                  {canManage && (
                    <div className="flex gap-2">
                      <Button
                        variant="secondary"
                        disabled={busy}
                        onClick={() => run(() => updateAlertRule(projectId, rule.id, { enabled: !enabled }), enabled ? 'Alert rule disabled' : 'Alert rule enabled')}
                      >
                        {enabled ? 'Disable' : 'Enable'}
                      </Button>
                      <Button
                        variant="secondary"
                        disabled={busy}
                        onClick={() => {
                          if (window.confirm('Delete this rule?')) {
                            run(() => deleteAlertRule(projectId, rule.id), 'Alert rule deleted');
                          }
                        }}
                      >
                        Delete
                      </Button>
                    </div>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
