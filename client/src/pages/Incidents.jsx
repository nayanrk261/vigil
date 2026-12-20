import { useEffect, useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import { listIncidents } from '../api/index.js';
import { Badge, Button, Card, EmptyState, ErrorBox, RelativeTime, Skeleton } from '../components/ui.jsx';
import useDocumentTitle from '../hooks/useDocumentTitle.js';

const STATUSES = ['', 'open', 'acknowledged', 'monitoring', 'resolved'];
const LIMIT = 20;

export default function Incidents() {
  useDocumentTitle('Incidents');
  const { projectId } = useOutletContext();
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    setData(null);
    listIncidents(projectId, { status, page, limit: LIMIT })
      .then((result) => {
        if (!cancelled) setData(result);
      })
      .catch((err) => {
        if (!cancelled) setError(err.message);
      });
    return () => {
      cancelled = true;
    };
  }, [projectId, status, page]);

  const totalPages = data ? Math.max(1, Math.ceil(data.total / LIMIT)) : 1;

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">Incidents</h2>
          <p className="text-sm text-slate-500">Track failures from detection through recovery and resolution.</p>
        </div>
        <select
          aria-label="Filter incidents by status"
          value={status}
          onChange={(event) => {
            setStatus(event.target.value);
            setPage(1);
          }}
          className="rounded-md border border-slate-300 bg-white px-2 py-1 text-sm"
        >
          {STATUSES.map((value) => (
            <option key={value} value={value}>
              {value || 'All statuses'}
            </option>
          ))}
        </select>
      </div>

      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500" aria-label="Incident status legend">
        <span>Statuses:</span>
        <Badge value="open" />
        <Badge value="acknowledged" />
        <Badge value="monitoring" />
        <Badge value="resolved" />
      </div>

      <ErrorBox message={error} />

      {data === null ? (
        <Skeleton rows={4} />
      ) : data.items.length === 0 ? (
        <Card>
          <EmptyState>
            No incidents found. <Link to="../services" className="text-indigo-600 hover:underline">Review monitored services</Link>.
          </EmptyState>
        </Card>
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-xs uppercase text-slate-500">
                <tr>
                  <th className="pb-2">Service</th>
                  <th className="pb-2">Status</th>
                  <th className="pb-2">Severity</th>
                  <th className="pb-2">Started</th>
                  <th className="pb-2">Resolved</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.items.map((incident) => (
                  <tr key={incident.id} className="hover:bg-slate-50">
                    <td className="py-2">
                      <Link
                        to={incident.id}
                        className="font-medium text-indigo-600 hover:underline"
                      >
                        {incident.service?.name || incident.title || 'Incident'}
                      </Link>
                    </td>
                    <td className="py-2">
                      <Badge value={incident.status} />
                    </td>
                    <td className="py-2">
                      <Badge value={incident.severity} />
                    </td>
                    <td className="py-2"><RelativeTime value={incident.startedAt ?? incident.createdAt} /></td>
                    <td className="py-2"><RelativeTime value={incident.resolvedAt} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-4 flex items-center justify-between text-sm text-slate-500">
            <span>
              Page {page} of {totalPages} · {data.total} total
            </span>
            <span className="flex gap-2">
              <Button variant="secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>
                Previous
              </Button>
              <Button
                variant="secondary"
                disabled={page >= totalPages}
                onClick={() => setPage(page + 1)}
              >
                Next
              </Button>
            </span>
          </div>
        </Card>
      )}
    </div>
  );
}
