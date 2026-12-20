import { useEffect, useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { getServiceStats, getSummary, listAlertRules, listIncidents } from '../api/index.js';
import { Badge, Button, Card, EmptyState, ErrorBox, Skeleton } from '../components/ui.jsx';
import useDocumentTitle from '../hooks/useDocumentTitle.js';

const RANGES = ['24h', '7d'];
const REFRESH_MS = 30000;

function StatCard({ label, value, tone = '' }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-4">
      <p className="text-xs uppercase tracking-wide text-slate-500">{label}</p>
      <p className={`mt-1 text-2xl font-bold ${tone}`}>{value}</p>
    </div>
  );
}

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
  const { projectId, role } = useOutletContext();
  const [range, setRange] = useState('24h');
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
  }, [projectId, range]);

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
  }, [projectId]);

  // Default the chart to the first service.
  useEffect(() => {
    if (!selected && summary?.services.length) setSelected(summary.services[0].id);
  }, [summary, selected]);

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
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">Overview</h2>
          <p className="text-sm text-slate-500">Health, response time, and incident outcomes at a glance.</p>
        </div>
        <div className="flex gap-1 rounded-md border border-slate-200 bg-white p-1">
          {RANGES.map((value) => (
            <button
              key={value}
              onClick={() => setRange(value)}
              className={`rounded px-3 py-1 text-sm ${
                range === value ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {value}
            </button>
          ))}
        </div>
      </div>

      <ErrorBox message={error} />

      {!checklistDismissed && completed < checklist.length && (
        <Card
          title="Getting started"
          action={<span className="text-xs text-slate-500">{completed} of 3 done</span>}
        >
          <div className="space-y-2 text-sm">
            <div className="flex items-center justify-between gap-3">
              <span className={checklist[0].done ? 'text-slate-400 line-through' : ''}>
                {checklist[0].done ? '✓' : '○'} Add a service
              </span>
              {!checklist[0].done && (role === 'admin' ? (
                <Link to="services" className="text-indigo-600 hover:underline">Add service</Link>
              ) : <span className="text-xs text-slate-500">Ask an admin</span>)}
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className={checklist[1].done ? 'text-slate-400 line-through' : ''}>
                {checklist[1].done ? '✓' : '○'} Create an alert rule
              </span>
              {!checklist[1].done && <Link to="alerts" className="text-indigo-600 hover:underline">Create rule</Link>}
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className={checklist[2].done ? 'text-slate-400 line-through' : ''}>
                {checklist[2].done ? '✓' : '○'} See an incident
              </span>
              {!checklist[2].done && <span className="text-xs text-slate-500">Appears after repeated failures</span>}
            </div>
            <Button type="button" variant="secondary" onClick={dismissChecklist}>Dismiss</Button>
          </div>
        </Card>
      )}

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Services" value={totals.services} />
        <StatCard label="Up" value={totals.up} tone="text-green-600" />
        <StatCard label="Down" value={totals.down} tone={totals.down ? 'text-red-600' : ''} />
        <StatCard
          label="Open incidents"
          value={totals.openIncidents}
          tone={totals.openIncidents ? 'text-red-600' : ''}
        />
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <Card title="Services" className="lg:col-span-2">
          {services.length === 0 ? (
            <EmptyState>
              No services yet. Add one in the{' '}
              <Link to="services" className="text-indigo-600 hover:underline">
                Services
              </Link>{' '}
              tab.
            </EmptyState>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="text-xs uppercase text-slate-500">
                  <tr>
                    <th className="pb-2">Name</th>
                    <th className="pb-2">State</th>
                    <th className="pb-2">Uptime</th>
                    <th className="pb-2">Avg response</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {services.map((service) => (
                    <tr
                      key={service.id}
                      onClick={() => setSelected(service.id)}
                      className={`cursor-pointer hover:bg-slate-50 ${
                        selected === service.id ? 'bg-indigo-50' : ''
                      }`}
                    >
                      <td className="py-2 font-medium">{service.name}</td>
                      <td className="py-2">
                        {service.active === false ? (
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
              <span className="text-slate-500">Active</span>
              <span className="flex gap-1">
                {activeEntries.length === 0 ? (
                  <span className="text-slate-400">none</span>
                ) : (
                  activeEntries.map(([key, count]) => (
                    <Badge key={key} value={`${key}: ${count}`} tone="red" />
                  ))
                )}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Resolved ({range})</span>
              <span>{incidents.resolvedInRange}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Avg time to resolve</span>
              <span>
                {incidents.mttrMinutes === null ? '-' : `${Math.round(incidents.mttrMinutes)} min`}
              </span>
            </div>
            <Link to="incidents" className="block pt-2 text-indigo-600 hover:underline">
              View all incidents →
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
              className="rounded-md border border-slate-300 bg-white px-2 py-1 text-sm"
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
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} unit=" ms" width={70} />
                <Tooltip />
                <Line
                  type="monotone"
                  dataKey="avgResponseMs"
                  name="Avg response (ms)"
                  stroke="#4f46e5"
                  strokeWidth={2}
                  dot={{ r: 2 }}
                  activeDot={{ r: 4 }}
                  connectNulls
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </Card>
    </div>
  );
}
