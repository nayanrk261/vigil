import { useCallback, useEffect, useState } from 'react';
import { ChevronDown, ChevronUp, Pause, Play, Plus } from 'lucide-react';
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
  const { projectId, role, dataVersion } = useOutletContext();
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
  }, [load, dataVersion]);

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
      <ErrorBox message={error} />

      {canCreate && (
        <Card title="Add service" id="add-service" className="scroll-mt-24">
          <form onSubmit={handleCreate} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <label className="space-y-1">
              <span className="block text-xs font-medium text-muted">Name</span>
              <input
                className={inputClass}
                placeholder="Name"
                value={form.name}
                onChange={update('name')}
                required
              />
            </label>
            <label className="space-y-1 lg:col-span-2">
              <span className="block text-xs font-medium text-muted">URL</span>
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
              <span className="block text-xs font-medium text-muted">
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
              <span className="block text-xs font-medium text-muted">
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
            <div className="flex justify-end sm:col-span-2 lg:col-span-5"><Button type="submit" disabled={creating} className="h-9"><Plus size={16}/>{creating ? 'Adding...' : 'Add service'}</Button></div>
          </form>
          <p className="mt-3 text-xs text-muted">
            Local test target: run <code>npm run fake-service</code> in the server folder and use its
            URL.
          </p>
        </Card>
      )}

      {services === null ? (
        <Skeleton rows={3} />
      ) : services.length === 0 ? (
        <EmptyState action={canCreate ? <a href="#add-service" className="inline-flex h-8 items-center rounded-md border border-border px-3 text-xs font-medium text-text hover:bg-surface-2">Add service</a> : null}>No services yet</EmptyState>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border bg-surface"><table className="w-full min-w-[820px] text-left text-sm"><thead className="border-b border-border text-xs text-muted"><tr><th className="px-3 py-2 font-medium">Service</th><th className="px-3 py-2 font-medium">Status</th><th className="px-3 py-2 font-medium">Interval</th><th className="px-3 py-2 font-medium">Threshold</th><th className="px-3 py-2 font-medium">Last check</th><th className="px-3 py-2 text-right font-medium">Actions</th></tr></thead><tbody>{services.map((service) => <ServiceRows key={service.id} service={service} canCreate={canCreate} updatingId={updatingId} open={openId === service.id} checks={checks} onToggleActive={toggleActive} onToggleChecks={toggleChecks}/>)}</tbody></table></div>
      )}
    </div>
  );
}

function ServiceRows({ service, canCreate, updatingId, open, checks, onToggleActive, onToggleChecks }) {
  const state = service.demo ? 'Demo' : service.active === false ? 'paused' : service.state || 'unknown';
  return <><tr className="h-11 border-b border-border hover:bg-surface-2"><td className="px-3"><p className="font-medium text-text">{service.name}</p><p className="max-w-sm truncate font-mono text-xs text-muted" title={service.url}>{service.url}</p></td><td className="px-3"><Badge value={state}/></td><td className="px-3 text-muted">{service.intervalSec ?? '?'}s</td><td className="px-3 text-muted">{service.failThreshold ?? '?'}</td><td className="px-3 text-muted"><RelativeTime value={service.lastCheckedAt}/></td><td className="px-3"><div className="flex justify-end gap-1">{canCreate && <Button variant="ghost" disabled={service.demo || updatingId === service.id} title={service.demo ? 'Demo services cannot be resumed' : undefined} onClick={() => onToggleActive(service)}>{service.active === false ? <Play size={14}/> : <Pause size={14}/>} {updatingId === service.id ? 'Saving...' : service.active === false ? 'Resume' : 'Pause'}</Button>}<Button variant="ghost" onClick={() => onToggleChecks(service.id)}>{open ? <ChevronUp size={14}/> : <ChevronDown size={14}/>} Checks</Button></div></td></tr>{open && <tr className="border-b border-border bg-surface-2/40"><td colSpan="6" className="p-3">{checks.length === 0 ? <p className="text-sm text-muted">No checks recorded yet.</p> : <table className="w-full text-left text-sm"><thead className="text-xs text-muted"><tr><th className="pb-2 font-medium">When</th><th className="pb-2 font-medium">Result</th><th className="pb-2 font-medium">Status</th><th className="pb-2 font-medium">Response</th></tr></thead><tbody className="divide-y divide-border">{checks.map((check) => <tr key={check.id} className="h-9"><td><RelativeTime value={check.checkedAt}/></td><td><Badge value={check.status}/></td><td>{check.statusCode ?? check.error ?? '-'}</td><td>{check.responseMs ?? '-'} ms</td></tr>)}</tbody></table>}</td></tr>}</>;
}
