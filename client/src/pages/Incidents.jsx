import { PageHeading } from '../components/ProjectPage.jsx';
import { useEffect, useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import { listIncidents } from '../api/index.js';
import { Badge, Button, Card, EmptyState, ErrorBox, RelativeTime, Skeleton } from '../components/ui.jsx';
import useDocumentTitle from '../hooks/useDocumentTitle.js';

const STATUSES = ['', 'open', 'acknowledged', 'monitoring', 'resolved'];
const LIMIT = 20;

export default function Incidents() {
  useDocumentTitle('Incidents');
  const { projectId, dataVersion } = useOutletContext();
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
  }, [projectId, status, page, dataVersion]);

  const totalPages = data ? Math.max(1, Math.ceil(data.total / LIMIT)) : 1;

  return (
    <div className="space-y-4">
      <PageHeading title="Incidents" description="Track failures from the first alert through resolution.">
        <select
          aria-label="Filter incidents by status"
          value={status}
          onChange={(event) => {
            setStatus(event.target.value);
            setPage(1);
          }}
          className="h-9 rounded-md border border-border bg-surface px-3 text-sm text-text outline-none focus:border-accent focus:ring-2 focus:ring-accent/25"
        >
          {STATUSES.map((value) => (
            <option key={value} value={value}>
              {value ? value[0].toUpperCase() + value.slice(1) : 'All statuses'}
            </option>
          ))}
        </select>
      </PageHeading>

      <div className="flex flex-wrap items-center gap-3 text-xs text-muted" aria-label="Incident status legend">
        <span>Status:</span>
        <Badge value="open" />
        <Badge value="acknowledged" />
        <Badge value="monitoring" />
        <Badge value="resolved" />
      </div>

      <ErrorBox message={error} />

      {data === null ? (
        <Skeleton rows={4} />
      ) : data.items.length === 0 ? (
        <Card><EmptyState>{status ? "No incidents match this status." : "No incidents. When a service fails repeatedly, an incident will appear here."}</EmptyState></Card>
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full incident-table text-left text-sm">
              <thead className="border-b border-border text-xs text-muted">
                <tr>
                  <th className="px-2 pb-2 font-medium">Service</th>
                  <th className="px-2 pb-2 font-medium">Status</th>
                  <th className="px-2 pb-2 font-medium">Severity</th>
                  <th className="px-2 pb-2 font-medium">Started</th>
                  <th className="px-2 pb-2 font-medium">Resolved</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {data.items.map((incident) => (
                  <tr key={incident.id} className="h-11 hover:bg-surface-2">
                    <td className="px-2">
                      <Link
                        to={incident.id}
                        className="font-medium text-accent hover:underline"
                      >
                        {incident.service?.name || incident.title || 'Incident'}
                      </Link>
                    </td>
                    <td className="px-2">
                      <Badge value={incident.status} />
                    </td>
                    <td className="px-2">
                      <Badge value={incident.severity} />
                    </td>
                    <td className="px-2"><span className="md:hidden">Started </span><RelativeTime value={incident.startedAt ?? incident.createdAt} /></td>
                    <td className="px-2">{incident.resolvedAt && <span className="md:hidden">Resolved </span>}<RelativeTime empty="Not resolved" value={incident.resolvedAt} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {totalPages > 1 && <div className="mt-4 flex flex-wrap gap-3 items-center justify-between text-sm text-muted">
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
          </div>}
        </Card>
      )}
    </div>
  );
}
