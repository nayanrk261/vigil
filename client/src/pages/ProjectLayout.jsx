import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, Outlet, useLocation, useOutletContext, useParams } from 'react-router-dom';
import { getProject, idOf, listServices } from '../api/index.js';
import { useAuth } from '../auth/AuthContext.jsx';
import { ErrorBox, Skeleton } from '../components/ui.jsx';

const pageMeta = {
  overview: ['Overview', 'Service health and incident activity.'],
  services: ['Services', 'Monitored endpoints and recent checks.'],
  incidents: ['Incidents', 'Failures, recovery, and resolution history.'],
  members: ['Members', 'Project access and roles.'],
  alerts: ['Alerts', 'Webhook and email notification rules.'],
  settings: ['Settings', 'Project configuration and data.'],
};
const RANGES = ['24h', '7d'];

export default function ProjectLayout() {
  const { projectId } = useParams();
  const location = useLocation();
  const { openTour, setShellProject, reportSummary } = useOutletContext();
  const { user } = useAuth();
  const [project, setProject] = useState(null);
  const [error, setError] = useState('');
  const [hasDemoData, setHasDemoData] = useState(false);
  const [dataVersion, setDataVersion] = useState(0);
  const [range, setRange] = useState('24h');
  const autoOfferAttemptedFor = useRef(new Set());

  const reload = useCallback(async () => {
    try { setProject(await getProject(projectId)); setError(''); }
    catch (err) { setError(err.message); }
  }, [projectId]);

  const loadDemoState = useCallback(async () => {
    const services = await listServices(projectId);
    setHasDemoData(services.some((service) => service.demo === true));
  }, [projectId]);

  const refreshProjectData = useCallback(async () => {
    await Promise.all([reload(), loadDemoState()]);
    setDataVersion((value) => value + 1);
  }, [loadDemoState, reload]);

  useEffect(() => { setProject(null); reload(); loadDemoState().catch(() => {}); }, [loadDemoState, reload]);

  const role = project?.members.find((member) => idOf(member.user) === user.id)?.role;
  useEffect(() => {
    if (!project) return undefined;
    setShellProject({ id: projectId, name: project.name, role, repoUrl: project.repoUrl });
    return () => setShellProject(null);
  }, [project, projectId, role, setShellProject]);

  useEffect(() => {
    if (!project || !user?.id || autoOfferAttemptedFor.current.has(user.id)) return;
    autoOfferAttemptedFor.current.add(user.id);
    queueMicrotask(() => {
      const key = `vigil_tour_offered_${user.id}`;
      try { if (localStorage.getItem(key)) return; localStorage.setItem(key, 'true'); }
      catch { return; }
      openTour();
    });
  }, [openTour, project, user?.id]);

  if (error && !project) return <div className="space-y-4"><ErrorBox message={error}/><Link to="/projects" className="text-sm text-accent hover:underline">Back to projects</Link></div>;
  if (!project) return <Skeleton rows={4}/>;

  const relativePath = location.pathname.split(`/projects/${projectId}/`)[1]?.split('/')[0];
  const [pageTitle, pageDescription] = pageMeta[relativePath] || pageMeta.overview;
  const isOverview = !relativePath;

  return <div className="space-y-4">
    <header className="flex min-h-11 items-start justify-between gap-3">
      <div><h1 className="text-[1.8667rem] font-semibold tracking-[-0.01em]">{pageTitle}</h1><p className="mt-0.5 text-sm text-muted">{pageDescription}</p></div>
      {isOverview && <div className="flex shrink-0 rounded-md border border-border bg-surface p-0.5" aria-label="Dashboard time range">{RANGES.map((value) => <button key={value} type="button" onClick={() => setRange(value)} className={`h-7 rounded px-2.5 text-xs font-medium ${range === value ? 'bg-surface-2 text-text' : 'text-muted hover:text-text'}`} aria-pressed={range === value}>{value}</button>)}</div>}
    </header>
    {isOverview && hasDemoData && <p className="text-xs text-muted">This project contains demo data. {role === 'admin' && <Link to="settings" className="text-accent hover:underline">Manage it in Settings</Link>}</p>}
    <Outlet context={{ project, projectId, role, reload, refreshProjectData, dataVersion, reportSummary, range, setRange, hasDemoData }}/>
  </div>;
}
