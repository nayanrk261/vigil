import { useCallback, useEffect, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { createAlertRule, deleteAlertRule, idOf, listAlertRules, updateAlertRule } from '../api/index.js';
import { useAuth } from '../auth/AuthContext.jsx';
import { Badge, Button, Card, EmptyState, ErrorBox, Spinner, inputClass } from '../components/ui.jsx';

const EVENTS = ['opened', 'reopened', 'resolved'];
const SEVERITIES = ['minor', 'major', 'critical'];

export default function Alerts() {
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

  async function run(action) {
    setError('');
    setBusy(true);
    try {
      await action();
      await load();
    } catch (err) {
      setError(err.message);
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
    });
  }

  return (
    <div className="space-y-5">
      <h2 className="text-lg font-semibold">Alert rules</h2>
      <ErrorBox message={error} />

      <>
        <Card title="New rule">
          <form onSubmit={handleCreate} className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-3">
              <select
                className={inputClass}
                value={form.channel}
                onChange={(event) => setForm({ ...form, channel: event.target.value })}
              >
                <option value="webhook">webhook</option>
                <option value="email">email</option>
              </select>
              <input
                className={`${inputClass} sm:col-span-2`}
                placeholder={form.channel === 'webhook' ? 'https://your-webhook-url' : 'you@example.com'}
                value={form.target}
                onChange={(event) => setForm({ ...form, target: event.target.value })}
                required={form.channel === 'webhook'}
              />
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
        <Spinner />
      ) : rules.length === 0 ? (
        <Card>
          <EmptyState>No alert rules yet.</EmptyState>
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
                      <h3 className="font-semibold">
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
                        onClick={() => run(() => updateAlertRule(projectId, rule.id, { enabled: !enabled }))}
                      >
                        {enabled ? 'Disable' : 'Enable'}
                      </Button>
                      <Button
                        variant="secondary"
                        disabled={busy}
                        onClick={() => {
                          if (window.confirm('Delete this rule?')) {
                            run(() => deleteAlertRule(projectId, rule.id));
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
