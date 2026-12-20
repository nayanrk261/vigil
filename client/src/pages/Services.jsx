import { useCallback, useEffect, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { createService, listChecks, listServices, updateService } from '../api/index.js';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorBox,
  RelativeTime,
  Skeleton,
  inputClass,
} from '../components/ui.jsx';
import { showToast } from '../components/toast.js';
import useDocumentTitle from '../hooks/useDocumentTitle.js';

export default function Services() {
  useDocumentTitle('Services');
  const { projectId, role } = useOutletContext();
  const canCreate = role === 'admin';
  const [services, setServices] = useState(null);
  const [error, setError] = useState('');
  const [form, setForm] = useState({ name: '', url: '', intervalSec: 60, failThreshold: 3 });
  const [creating, setCreating] = useState(false);
  const [updatingId, setUpdatingId] = useState('');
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
        intervalSec: Number(form.intervalSec),
        failThreshold: Number(form.failThreshold),
      });
      setForm({ name: '', url: '', intervalSec: 60, failThreshold: 3 });
      await load();
      showToast('Service added');
    } catch (err) {
      setError(err.message);
      showToast(err.message, 'error');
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

  async function toggleActive(service) {
    setError('');
    setUpdatingId(service.id);
    try {
      await updateService(projectId, service.id, { active: !service.active });
      await load();
      showToast(service.active === false ? 'Service resumed' : 'Service paused');
    } catch (err) {
      setError(err.message);
      showToast(err.message, 'error');
    } finally {
      setUpdatingId('');
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-semibold">Services</h2>
        <p className="text-sm text-slate-500">Monitor endpoints and inspect their latest scheduled checks.</p>
      </div>
      <ErrorBox message={error} />

      {canCreate && (
        <Card title="Add service">
          <form onSubmit={handleCreate} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <label className="space-y-1">
              <span className="block text-xs font-medium text-slate-600">Name</span>
              <input
                className={inputClass}
                placeholder="Name"
                value={form.name}
                onChange={update('name')}
                required
              />
            </label>
            <label className="space-y-1 lg:col-span-2">
              <span className="block text-xs font-medium text-slate-600">URL</span>
              <input
                className={inputClass}
                type="url"
                placeholder="https://example.com/health"
                value={form.url}
                onChange={update('url')}
                required
              />
            </label>
            <label className="space-y-1">
              <span className="block text-xs font-medium text-slate-600">
                Check every (seconds)
              </span>
              <input
                className={inputClass}
                type="number"
                min="30"
                title="Check interval (seconds)"
                placeholder="Interval (s)"
                value={form.intervalSec}
                onChange={update('intervalSec')}
                required
              />
            </label>
            <label className="space-y-1">
              <span className="block text-xs font-medium text-slate-600">
                Failures before incident opens
              </span>
              <input
                className={inputClass}
                type="number"
                min="1"
                title="Failures before an incident opens"
                placeholder="Threshold"
                value={form.failThreshold}
                onChange={update('failThreshold')}
                required
              />
            </label>
            <Button type="submit" disabled={creating} className="sm:col-span-2 lg:col-span-5">
              {creating ? 'Adding...' : 'Add service'}
            </Button>
          </form>
          <p className="mt-2 text-xs text-slate-400">
            Local test target: run <code>npm run fake-service</code> in the server folder and use its
            URL.
          </p>
        </Card>
      )}

      {services === null ? (
        <Skeleton rows={3} />
      ) : services.length === 0 ? (
        <Card>
          <EmptyState>
            {canCreate
              ? 'No services yet. Use the Add service form above to create the first monitor.'
              : 'No services yet. Ask a project admin to add one.'}
          </EmptyState>
        </Card>
      ) : (
        <div className="space-y-3">
          {services.map((service) => (
            <Card key={service.id}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-semibold">{service.name}</h3>
                    {service.active === false ? (
                      <Badge value="paused" tone="slate" />
                    ) : (
                      <Badge value={service.state || 'unknown'} />
                    )}
                  </div>
                  <p className="text-sm text-slate-500">{service.url}</p>
                  <p className="text-xs text-slate-400">
                    every {service.intervalSec ?? '?'}s · threshold {service.failThreshold ?? '?'} · last
                    check <RelativeTime value={service.lastCheckedAt} />
                  </p>
                </div>
                <div className="flex gap-2">
                  {canCreate && (
                    <Button
                      variant="secondary"
                      disabled={updatingId === service.id}
                      onClick={() => toggleActive(service)}
                    >
                      {updatingId === service.id
                        ? 'Saving...'
                        : service.active === false
                          ? 'Resume'
                          : 'Pause'}
                    </Button>
                  )}
                  <Button variant="secondary" onClick={() => toggleChecks(service.id)}>
                    {openId === service.id ? 'Hide checks' : 'Recent checks'}
                  </Button>
                </div>
              </div>

              {openId === service.id && (
                <div className="mt-3 border-t border-slate-100 pt-3">
                  {checks.length === 0 ? (
                    <EmptyState>No checks recorded yet.</EmptyState>
                  ) : (
                    <div className="overflow-x-auto">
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
                            <td className="py-1"><RelativeTime value={check.checkedAt} /></td>
                            <td className="py-1">
                              <Badge value={check.status} />
                            </td>
                            <td className="py-1">{check.statusCode ?? check.error ?? '-'}</td>
                            <td className="py-1">{check.responseMs ?? '-'} ms</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    </div>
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
