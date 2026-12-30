import { lazy, Suspense, useEffect, useState } from 'react';
import { CheckCircle2, Circle } from 'lucide-react';
import { Link, useOutletContext } from 'react-router-dom';
import { getServiceStats, getSummary, listAlertRules, listIncidents } from '../api/index.js';
import { Badge, Card, EmptyState, ErrorBox, Skeleton } from '../components/ui.jsx';
import useDocumentTitle from '../hooks/useDocumentTitle.js';

const REFRESH_MS = 30000;
const ResponseTimeChart = lazy(() => import('../components/ResponseTimeChart.jsx'));

function StatCard({ label, value, valueTone = 'text-text' }) { return <div className="p-4"><p className="text-xs text-muted">{label}</p><p className={`mt-1 text-2xl font-semibold tracking-[-0.01em] ${valueTone}`}>{value}</p></div>; }

function pct(value) {
  return value === null || value === undefined ? '-' : `${Number(value).toFixed(2)}%`;
}

function ms(value) {
  return value === null || value === undefined ? '-' : `${Math.round(value)} ms`;
}

function bucketLabel(value, range) {
  if (!value) return '';
  const date = new Date(value);
  return range === '24h'
    ? date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : date.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

export default function Overview() {
  useDocumentTitle('Overview');
  const { projectId, role, dataVersion, reportSummary, range } = useOutletContext();
  const [summary, setSummary] = useState(null);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState('');
  const [stats, setStats] = useState([]);
  const [statsError, setStatsError] = useState('');
  const [onboarding, setOnboarding] = useState({ rules: false, incidents: false });
  const [checklistDismissed, setChecklistDismissed] = useState(() => {
    try {
      return localStorage.getItem(`vigil_checklist_dismissed_${projectId}`) === 'true';
    } catch {
      return false;
    }
  });

  // Summary: load now, then refresh every 30 seconds.
  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const data = await getSummary(projectId, range);
        if (!cancelled) {
          setSummary(data);
          reportSummary?.(projectId, data);
          setError('');
        }
      } catch (err) {
        if (!cancelled) setError(err.message);
      }
    }
    setSummary(null);
    load();
    const timer = setInterval(load, REFRESH_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [projectId, range, dataVersion, reportSummary]);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      listAlertRules(projectId),
      listIncidents(projectId, { page: 1, limit: 1 }),
    ]).then(([rules, incidentData]) => {
      if (!cancelled) {
        setOnboarding({ rules: rules.length > 0, incidents: incidentData.total > 0 });
      }
    }).catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [projectId, dataVersion]);

  // Keep the chart selection valid as services are added or removed.
  useEffect(() => {
    if (!summary) return;
    const next = summary.services.some((service) => service.id === selected)
      ? selected
      : (summary.services[0]?.id || '');
    if (next !== selected) setSelected(next);
    if (!next && stats.length > 0) setStats([]);
  }, [summary, selected, stats.length]);

  // Chart data for the selected service.
  useEffect(() => {
    if (!selected) return;
    let cancelled = false;
    setStatsError('');
    getServiceStats(projectId, selected, range)
      .then((data) => {
        if (!cancelled) setStats(data);
      })
      .catch((err) => {
        if (!cancelled) setStatsError(err.message);
      });
    return () => {
      cancelled = true;
    };
  }, [projectId, selected, range]);

  if (error && !summary) return <ErrorBox message={error} />;
  if (!summary) return <Skeleton rows={5} />;

  const { totals, services, incidents } = summary;
  const chartData = stats.map((bucket) => ({
    label: bucketLabel(bucket.t, range),
    avgResponseMs: bucket.avgResponseMs === null ? null : Math.round(bucket.avgResponseMs),
  }));
  const activeEntries = Object.entries(incidents.active).filter(([, count]) => count > 0);
  const checklist = [
    { done: totals.services > 0, label: 'Add a service' },
    { done: onboarding.rules, label: 'Create an alert rule' },
    { done: onboarding.incidents, label: 'See an incident' },
  ];
  const completed = checklist.filter((item) => item.done).length;

  function dismissChecklist() {
    try {
      localStorage.setItem(`vigil_checklist_dismissed_${projectId}`, 'true');
    } catch {
      // Storage can be unavailable in private or restricted browser contexts.
    }
    setChecklistDismissed(true);
  }

  return (
    <div className="space-y-5">
      <ErrorBox message={error} />

      {!checklistDismissed && completed < checklist.length && (
        <Card
          title="Getting started"
          action={<span className="text-xs text-muted">{completed} of 3 done</span>}
        >
          <div className="space-y-3 text-sm">
            <div className="h-1.5 overflow-hidden rounded-full bg-surface-2"><div className="h-full rounded-full bg-success transition-all" style={{width:`${(completed / checklist.length) * 100}%`}}/></div>
            <div className="flex items-center justify-between gap-3">
              <span className={`flex items-center gap-2 ${checklist[0].done ? 'text-muted line-through' : ''}`}>
                {checklist[0].done ? <CheckCircle2 size={17} className="fill-success text-success"/> : <Circle size={17} className="text-muted"/>} Add a service
              </span>
              {!checklist[0].done && (role === 'admin' ? (
                <Link to="services" className="rounded-lg border border-border px-2.5 py-1.5 text-xs font-semibold text-accent hover:bg-surface-2">Add service</Link>
              ) : <span className="text-xs text-muted">Ask an admin</span>)}
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className={`flex items-center gap-2 ${checklist[1].done ? 'text-muted line-through' : ''}`}>
                {checklist[1].done ? <CheckCircle2 size={17} className="fill-success text-success"/> : <Circle size={17} className="text-muted"/>} Create an alert rule
              </span>
              {!checklist[1].done && <Link to="alerts" className="rounded-lg border border-border px-2.5 py-1.5 text-xs font-semibold text-accent hover:bg-surface-2">Create rule</Link>}
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className={`flex items-center gap-2 ${checklist[2].done ? 'text-muted line-through' : ''}`}>
                {checklist[2].done ? <CheckCircle2 size={17} className="fill-success text-success"/> : <Circle size={17} className="text-muted"/>} See an incident
              </span>
              {!checklist[2].done && <span className="text-xs text-muted">Appears after repeated failures</span>}
            </div>
            <button type="button" className="text-xs text-muted underline-offset-4 hover:text-text hover:underline" onClick={dismissChecklist}>Dismiss</button>
          </div>
        </Card>
      )}

      <div className="grid grid-cols-2 divide-x divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface lg:grid-cols-4 lg:divide-y-0">
        <StatCard label="Services" value={totals.services}/>
        <StatCard label="Up" value={totals.up} valueTone="text-success"/>
        <StatCard label="Down" value={totals.down} valueTone={totals.down ? 'text-danger' : 'text-text'}/>
        <StatCard label="Open incidents" value={totals.openIncidents} valueTone={totals.openIncidents ? 'text-danger' : 'text-text'}/>
      </div>

      <div className="grid items-start gap-5 lg:grid-cols-3">
        <Card title="Services" className="lg:col-span-2">
          {services.length === 0 ? (
            <EmptyState action={role === 'admin' ? <Link to="services" className="inline-flex h-8 items-center rounded-md border border-border px-3 text-xs font-medium text-text hover:bg-surface-2">Add service</Link> : null}>No services yet</EmptyState>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-xl text-left text-sm">
                <thead className="border-b border-border text-xs text-muted">
                  <tr>
                    <th className="pb-2 font-medium">Name</th>
                    <th className="pb-2 font-medium">State</th>
                    <th className="pb-2 font-medium">Uptime</th>
                    <th className="pb-2 font-medium">Avg response</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {services.map((service) => (
                    <tr
                      key={service.id}
                      onClick={() => setSelected(service.id)}
                      className={`h-11 cursor-pointer hover:bg-surface-2 ${
                        selected === service.id ? 'bg-surface-2' : ''
                      }`}
                    >
                      <td className="py-2 font-medium">{service.name}</td>
                      <td className="py-2">
                        {service.demo ? (
                          <Badge value="Demo" tone="indigo" />
                        ) : service.active === false ? (
                          <Badge value="paused" tone="slate" />
                        ) : (
                          <Badge value={service.state || 'unknown'} />
                        )}
                      </td>
                      <td className="py-2">{pct(service.uptimePct)}</td>
                      <td className="py-2">{ms(service.avgResponseMs)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card title="Incidents">
          <div className="space-y-2 text-sm">
            <div className="flex items-center justify-between">
              <span className="text-muted">Active</span>
              <span className="flex gap-1">
                {activeEntries.length === 0 ? (
                  <span className="text-muted">none</span>
                ) : (
                  activeEntries.map(([key, count]) => (
                    <Badge key={key} value={`${key}: ${count}`} tone="red" />
                  ))
                )}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted">Resolved ({range})</span>
              <span>{incidents.resolvedInRange}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted">Avg time to resolve</span>
              <span>
                {incidents.mttrMinutes === null ? '-' : `${Math.round(incidents.mttrMinutes)} min`}
              </span>
            </div>
            <Link to="incidents" className="block pt-2 text-accent hover:underline">
              View all incidents
            </Link>
          </div>
        </Card>
      </div>

      <Card
        title="Response time"
        action={
          services.length > 0 && (
            <select
              aria-label="Service for response-time chart"
              value={selected}
              onChange={(event) => setSelected(event.target.value)}
              className="h-9 rounded-md border border-border bg-surface px-3 text-sm text-text outline-none focus:border-accent focus:ring-2 focus:ring-accent/25"
            >
              {services.map((service) => (
                <option key={service.id} value={service.id}>
                  {service.name}
                </option>
              ))}
            </select>
          )
        }
      >
        <ErrorBox message={statsError} />
        {chartData.length === 0 ? (
          <EmptyState>No data for this range yet.</EmptyState>
        ) : (
          <div className="h-64">
            <Suspense fallback={<Skeleton className="h-full w-full" />}>
              <ResponseTimeChart data={chartData} />
            </Suspense>
          </div>
        )}
      </Card>
    </div>
  );
}
