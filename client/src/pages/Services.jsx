import { PageHeading, PanelToggle } from '../components/ProjectPage.jsx';
import { useCallback, useEffect, useRef, useState } from 'react';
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
  const { projectId, role, dataVersion, reportServices } = useOutletContext();
  const canCreate = role === 'admin';
  const [services, setServices] = useState(null);
  const [expanded, setExpanded] = useState(null);
  const openForm = expanded ?? (services?.length === 0);
  const [error, setError] = useState('');
  const [form, setForm] = useState({ name: '', url: '', intervalSec: 60, failThreshold: 3 });
  const [creating, setCreating] = useState(false);
  const [updatingId, setUpdatingId] = useState('');
  const [openId, setOpenId] = useState('');
  const [checks, setChecks] = useState([]);

  const request = useRef(0);
  const checkRequest = useRef(0);
  const load = useCallback(async () => {
    const revision = ++request.current;
    try {
      const items = await listServices(projectId);
      if (revision !== request.current) return;
      setServices(items);
      reportServices(projectId, items);
    } catch (err) {
      if (revision === request.current) setError(err.message);
    }
  }, [projectId, reportServices]);

  useEffect(() => {
    const pending = request;
    load();
    const timer = setInterval(() => { if (!document.hidden) load(); }, 30000);
    return () => {
      pending.current++;
      clearInterval(timer);
      reportServices(projectId, null);
    };
  }, [load, dataVersion, projectId, reportServices]);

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
      setExpanded(false);
      showToast('Service added');
    } catch (err) {
      setError(err.message);
      showToast(err.message, 'error');
    } finally {
      setCreating(false);
    }
  }

  async function toggleChecks(serviceId) {
    const revision = ++checkRequest.current;
    if (openId === serviceId) {
      setOpenId('');
      return;
    }
    setOpenId(serviceId);
    setChecks([]);
    try {
      const results = await listChecks(projectId, serviceId, 10);
      if (revision === checkRequest.current) setChecks(results);
    } catch (err) {
      setError(err.message);
    }
  }

  async function toggleActive(service) {
    setError('');
    setUpdatingId(service.id);
    try {
      await updateService(projectId, service.id, { active: service.active === false });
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
      <PageHeading title="Services" description="Monitor endpoints and review their latest checks.">
        {canCreate && <PanelToggle label="Add service" controls="add-service" open={openForm} onChange={setExpanded}/>}
      </PageHeading>
      <ErrorBox message={error} />

      {canCreate && openForm && (
        <Card title="Add service" id="add-service" className="scroll-mt-24">
          <p className="mb-4 text-sm text-muted">Enter a public endpoint and choose how often Vigil should check it.</p>
          <form onSubmit={handleCreate} className="grid items-end gap-4 sm:grid-cols-2 lg:grid-cols-5">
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
                Failure threshold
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

        </Card>
      )}

      {services === null ? (
        <Skeleton rows={3} />
      ) : services.length === 0 ? (
        !openForm && <Card><EmptyState>No services yet. {canCreate ? "Add an endpoint to start monitoring." : "An admin can add the first endpoint."}</EmptyState></Card>
      ) : (
        <div className="data-panel"><table className="data-table services-table"><thead className="border-b border-border text-xs text-muted"><tr><th className="px-3 py-2 font-medium">Service</th><th className="px-3 py-2 font-medium">Status</th><th className="px-3 py-2 font-medium">Check interval</th><th className="px-3 py-2 font-medium">Failures to open incident</th><th className="px-3 py-2 font-medium">Last checked</th><th className="px-3 py-2 text-right font-medium">Actions</th></tr></thead><tbody>{services.map((service) => <ServiceRows key={service.id} service={service} canCreate={canCreate} updatingId={updatingId} open={openId === service.id} checks={checks} onToggleActive={toggleActive} onToggleChecks={toggleChecks}/>)}</tbody></table></div>
      )}
    </div>
  );
}

function intervalLabel(seconds) {
  if (!seconds) return 'Not set';
  return seconds % 60 === 0 ? 'every ' + seconds / 60 + ' min' : 'every ' + seconds + ' s';
}

function ServiceRows({ service, canCreate, updatingId, open, checks, onToggleActive, onToggleChecks }) {
  const state = service.active === false ? 'paused' : service.state || 'unknown';
  const label = { paused: 'Paused', up: 'Operational', down: 'Down' }[state]
    || (service.lastCheckedAt ? 'Unknown' : 'Waiting for first check');
  const failures = service.failureThreshold;
  return <>
    <tr className="service-row">
      <td>
        <div className="font-medium">{service.name} {service.demo && <Badge value="Demo"/>}</div>
        <div className="service-url" title={service.url}>{service.url?.split('/').map((part, i) => <span key={i}>{i > 0 && '/'}<wbr/>{part}</span>)}</div>
      </td>
      <td data-label="Status"><span className="service-state" data-state={state}>{label}</span></td>
      <td data-label="Check interval">{intervalLabel(service.intervalSeconds)}</td>
      <td data-label="Failures to open incident">{failures ? failures + (failures === 1 ? ' failure' : ' failures') : 'Not set'}</td>
      <td data-label="Last checked"><RelativeTime value={service.lastCheckedAt} empty="Not checked yet"/></td>
      <td><div className="row-actions">
        {canCreate && <Button variant="ghost" disabled={service.demo || updatingId === service.id}
          title={service.demo ? 'Demo services cannot be resumed' : undefined} onClick={() => onToggleActive(service)}>
          {service.active === false ? <Play size={15}/> : <Pause size={15}/>}
          {updatingId === service.id ? 'Saving...' : service.active === false ? 'Resume' : 'Pause'}
        </Button>}
        <Button variant="ghost" aria-expanded={open} onClick={() => onToggleChecks(service.id)}>
          {open ? <ChevronUp size={15}/> : <ChevronDown size={15}/>} Checks
        </Button>
      </div></td>
    </tr>
    {open && <tr className="check-history"><td colSpan="6">
      {!checks.length ? <p>No checks recorded yet.</p> : checks.map(check =>
        <div key={check.id} className="flex flex-wrap items-center gap-4 py-2">
          <RelativeTime value={check.checkedAt}/><Badge value={check.status}/>
          <span>{check.statusCode ?? check.error}</span>
          {check.responseMs != null && <span>{check.responseMs} ms</span>}
        </div>)}
    </td></tr>}
  </>;
}
