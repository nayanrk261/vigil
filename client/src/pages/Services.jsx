import { useCallback, useEffect, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { createService, listChecks, listServices } from '../api/index.js';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorBox,
  Spinner,
  inputClass,
  timeAgo,
} from '../components/ui.jsx';

export default function Services() {
  const { projectId } = useOutletContext();
  const [services, setServices] = useState(null);
  const [error, setError] = useState('');
  const [form, setForm] = useState({ name: '', url: '', intervalSeconds: 60, failureThreshold: 3 });
  const [creating, setCreating] = useState(false);
  const [openId, setOpenId] = useState('');
  const [checks, setChecks] = useState([]);

  const load = useCallback(async () => {
    try {
      setServices(await listServices(projectId));
    } catch (err) {
      setError(err.message);
    }
  }, [projectId]);

  useEffect(() => {
    load();
  }, [load]);

  function update(field) {
    return (event) => setForm((current) => ({ ...current, [field]: event.target.value }));
  }

  async function handleCreate(event) {
    event.preventDefault();
    setError('');
    setCreating(true);
    try {
      await createService(projectId, {
        name: form.name,
        url: form.url,
        intervalSeconds: Number(form.intervalSeconds),
        failureThreshold: Number(form.failureThreshold),
      });
      setForm({ name: '', url: '', intervalSeconds: 60, failureThreshold: 3 });
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setCreating(false);
    }
  }

  async function toggleChecks(serviceId) {
    if (openId === serviceId) {
      setOpenId('');
      return;
    }
    setOpenId(serviceId);
    setChecks([]);
    try {
      setChecks(await listChecks(projectId, serviceId, 10));
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="space-y-5">
      <ErrorBox message={error} />

      <Card title="Add service">
        <form onSubmit={handleCreate} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <input
            className={inputClass}
            placeholder="Name"
            value={form.name}
            onChange={update('name')}
            required
          />
          <input
            className={`${inputClass} lg:col-span-2`}
            type="url"
            placeholder="https://example.com/health"
            value={form.url}
            onChange={update('url')}
            required
          />
          <input
            className={inputClass}
            type="number"
            min="10"
            title="Check interval (seconds)"
            placeholder="Interval (s)"
            value={form.intervalSeconds}
            onChange={update('intervalSeconds')}
            required
          />
          <input
            className={inputClass}
            type="number"
            min="1"
            title="Failures before an incident opens"
            placeholder="Threshold"
            value={form.failureThreshold}
            onChange={update('failureThreshold')}
            required
          />
          <Button type="submit" disabled={creating} className="sm:col-span-2 lg:col-span-5">
            {creating ? 'Adding...' : 'Add service'}
          </Button>
        </form>
        <p className="mt-2 text-xs text-slate-400">
          Local test target: run <code>npm run fake-service</code> in the server folder and use its
          URL.
        </p>
      </Card>

      {services === null ? (
        <Spinner />
      ) : services.length === 0 ? (
        <EmptyState>No services yet.</EmptyState>
      ) : (
        <div className="space-y-3">
          {services.map((service) => (
            <Card key={service.id}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-semibold">{service.name}</h3>
                    <Badge value={service.state || 'unknown'} />
                  </div>
                  <p className="text-sm text-slate-500">{service.url}</p>
                  <p className="text-xs text-slate-400">
                    every {service.intervalSeconds ?? '?'}s · threshold{' '}
                    {service.failureThreshold ?? '?'} · last check {timeAgo(service.lastCheckedAt)}
                  </p>
                </div>
                <Button variant="secondary" onClick={() => toggleChecks(service.id)}>
                  {openId === service.id ? 'Hide checks' : 'Recent checks'}
                </Button>
              </div>

              {openId === service.id && (
                <div className="mt-3 border-t border-slate-100 pt-3">
                  {checks.length === 0 ? (
                    <EmptyState>No checks recorded yet.</EmptyState>
                  ) : (
                    <table className="w-full text-left text-sm">
                      <thead className="text-xs uppercase text-slate-500">
                        <tr>
                          <th className="pb-1">When</th>
                          <th className="pb-1">Result</th>
                          <th className="pb-1">Status</th>
                          <th className="pb-1">Time</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {checks.map((check) => (
                          <tr key={check.id}>
                            <td className="py-1">{timeAgo(check.checkedAt)}</td>
                            <td className="py-1">
                              <Badge
                                value={check.success ?? check.ok ? 'up' : 'down'}
                              />
                            </td>
                            <td className="py-1">{check.statusCode ?? check.error ?? '-'}</td>
                            <td className="py-1">
                              {check.responseTimeMs ?? check.responseMs ?? '-'} ms
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              )}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}