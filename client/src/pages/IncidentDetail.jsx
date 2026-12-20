import { useCallback, useEffect, useState } from 'react';
import { Link, useOutletContext, useParams } from 'react-router-dom';
import {
  acknowledgeIncident,
  addIncidentNote,
  assignIncident,
  getIncident,
  idOf,
  reopenIncident,
  resolveIncident,
} from '../api/index.js';
import { Badge, Button, Card, ErrorBox, RelativeTime, Skeleton, inputClass } from '../components/ui.jsx';
import { showToast } from '../components/toast.js';
import useDocumentTitle from '../hooks/useDocumentTitle.js';

export default function IncidentDetail() {
  useDocumentTitle('Incident details');
  const { projectId, project, role } = useOutletContext();
  const { incidentId } = useParams();
  const [incident, setIncident] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');

  const load = useCallback(async () => {
    try {
      setIncident(await getIncident(projectId, incidentId));
    } catch (err) {
      setError(err.message);
    }
  }, [projectId, incidentId]);

  useEffect(() => {
    load();
  }, [load]);

  async function run(action, successMessage = 'Incident updated') {
    setError('');
    setBusy(true);
    try {
      await action();
      await load();
      showToast(successMessage);
    } catch (err) {
      setError(err.message);
      showToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  async function handleNote(event) {
    event.preventDefault();
    if (!note.trim()) return;
    await run(() => addIncidentNote(projectId, incidentId, note.trim()), 'Note added');
    setNote('');
  }

  if (!incident) {
    return error ? <ErrorBox message={error} /> : <Skeleton rows={4} />;
  }

  const { status } = incident;
  const timeline = [...incident.timeline].sort((a, b) => new Date(b.at) - new Date(a.at));
  const canAct = ['admin', 'lead', 'developer'].includes(role);

  return (
    <div className="space-y-5">
      <Link to=".." relative="path" className="text-xs text-slate-500 hover:underline">
        ← All incidents
      </Link>

      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-lg font-semibold">
          {incident.service?.name || incident.title || 'Incident'}
        </h2>
        <Badge value={status} />
        <Badge value={incident.severity} />
      </div>
      <p className="text-sm text-slate-500">Review ownership, lifecycle actions, and the complete incident timeline.</p>

      <ErrorBox message={error} />

      <div className="grid gap-5 lg:grid-cols-3">
        <Card title="Details">
          <dl className="space-y-2 text-sm">
            <div className="flex justify-between">
              <dt className="text-slate-500">Started</dt>
              <dd><RelativeTime value={incident.startedAt ?? incident.createdAt} /></dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">Resolved</dt>
              <dd><RelativeTime value={incident.resolvedAt} /></dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">Assignee</dt>
              <dd className="max-w-48 truncate" title={incident.assignee?.email || undefined}>{incident.assignee?.email || 'Unassigned'}</dd>
            </div>
          </dl>

          {canAct && <div className="mt-4 flex flex-wrap gap-2">
            {status === 'open' && canAct && (
              <Button
                disabled={busy}
                onClick={() => run(() => acknowledgeIncident(projectId, incidentId), 'Incident acknowledged')}
              >
                Acknowledge
              </Button>
            )}
            {['open', 'acknowledged', 'monitoring'].includes(status) && canAct && (
              <Button
                variant="secondary"
                disabled={busy}
                onClick={() => run(() => resolveIncident(projectId, incidentId), 'Incident resolved')}
              >
                Resolve
              </Button>
            )}
            {status === 'resolved' && canAct && (
              <Button
                variant="danger"
                disabled={busy}
                onClick={() => run(() => reopenIncident(projectId, incidentId), 'Incident reopened')}
              >
                Reopen
              </Button>
            )}
          </div>}

          {canAct && <div className="mt-4">
            <label className="mb-1 block text-xs text-slate-500">Assign to</label>
            <select
              className={inputClass}
              value={incident.assignee ? idOf(incident.assignee) : ''}
              disabled={busy}
              onChange={(event) =>
                event.target.value &&
                run(() => assignIncident(projectId, incidentId, event.target.value), 'Assignee updated')
              }
            >
              <option value="">Select a member...</option>
              {project.members.map((member) => (
                <option key={idOf(member.user)} value={idOf(member.user)}>
                  {member.user?.email || idOf(member.user)} ({member.role})
                </option>
              ))}
            </select>
          </div>}
        </Card>

        <Card title="Timeline" className="lg:col-span-2">
          {canAct && <form onSubmit={handleNote} className="mb-4 flex gap-2">
            <label htmlFor="incident-note" className="sr-only">Incident note</label>
            <input
              id="incident-note"
              className={inputClass}
              placeholder="Add a note..."
              value={note}
              onChange={(event) => setNote(event.target.value)}
              maxLength={1000}
            />
            <Button type="submit" disabled={busy || !note.trim()}>
              Add
            </Button>
          </form>}

          {timeline.length === 0 ? (
            <p className="text-sm text-slate-500">No timeline entries.</p>
          ) : (
            <ol className="space-y-3 border-l border-slate-200 pl-4">
              {timeline.map((entry, index) => (
                <li key={entry.id ?? index} className="relative text-sm">
                  <span className="absolute -left-[21px] top-1.5 h-2 w-2 rounded-full bg-indigo-500" />
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge value={entry.type} tone="slate" />
                    <span className="text-xs text-slate-400"><RelativeTime value={entry.at} /></span>
                    <span className="max-w-52 truncate text-xs text-slate-500" title={entry.actor?.email || undefined}>
                      {entry.actor?.email || (entry.actor ? '' : 'system')}
                    </span>
                  </div>
                  {entry.message && <p className="mt-1 text-slate-700">{entry.message}</p>}
                </li>
              ))}
            </ol>
          )}
        </Card>
      </div>
    </div>
  );
}
