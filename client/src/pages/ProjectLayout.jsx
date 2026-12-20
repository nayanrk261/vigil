import { useCallback, useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useParams } from 'react-router-dom';
import { getProject, idOf, updateProject } from '../api/index.js';
import { useAuth } from '../auth/AuthContext.jsx';
import { Badge, Button, ErrorBox, Spinner, inputClass } from '../components/ui.jsx';
import GuidedTour from '../components/GuidedTour.jsx';
import { showToast } from '../components/toast.js';

const tabs = [
  { to: '', label: 'Overview', end: true },
  { to: 'services', label: 'Services' },
  { to: 'incidents', label: 'Incidents' },
  { to: 'members', label: 'Members' },
  { to: 'alerts', label: 'Alerts' },
];

export default function ProjectLayout() {
  const { projectId } = useParams();
  const { user } = useAuth();
  const [project, setProject] = useState(null);
  const [error, setError] = useState('');
  const [editingRepo, setEditingRepo] = useState(false);
  const [repoDraft, setRepoDraft] = useState('');
  const [repoError, setRepoError] = useState('');
  const [savingRepo, setSavingRepo] = useState(false);
  const tourStorageKey = `vigil_tour_offered_${user?.id || 'user'}`;
  const [tourOpen, setTourOpen] = useState(() => {
    try {
      return !localStorage.getItem(tourStorageKey);
    } catch {
      return false;
    }
  });

  useEffect(() => {
    if (!tourOpen) return;
    try {
      localStorage.setItem(tourStorageKey, 'true');
    } catch {
      // Storage can be unavailable in private or restricted browser contexts.
    }
  }, [tourOpen, tourStorageKey]);

  const reload = useCallback(async () => {
    try {
      setProject(await getProject(projectId));
      setError('');
    } catch (err) {
      setError(err.message);
    }
  }, [projectId]);

  useEffect(() => {
    setProject(null);
    reload();
  }, [reload]);

  if (error && !project) {
    return (
      <div className="space-y-3">
        <ErrorBox message={error} />
        <Link to="/projects" className="text-sm text-indigo-600 hover:underline">
          Back to projects
        </Link>
      </div>
    );
  }
  if (!project) return <Spinner label="Loading project..." />;

  const role = project.members.find((member) => idOf(member.user) === user.id)?.role;
  const safeRepoUrl = typeof project.repoUrl === 'string'
    && project.repoUrl.startsWith('https://github.com/')
    ? project.repoUrl
    : null;

  function beginRepoEdit() {
    setRepoDraft(project.repoUrl || '');
    setRepoError('');
    setEditingRepo(true);
  }

  async function saveRepo(value = repoDraft) {
    setSavingRepo(true);
    setRepoError('');
    try {
      await updateProject(projectId, { repoUrl: value });
      await reload();
      setEditingRepo(false);
      showToast(value ? 'Repository URL saved' : 'Repository URL cleared');
    } catch (err) {
      setRepoError(err.details?.[0]?.message || err.message);
      showToast(err.details?.[0]?.message || err.message, 'error');
    } finally {
      setSavingRepo(false);
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <Link to="/projects" className="text-xs text-slate-500 hover:underline">
          ← All projects
        </Link>
        <div className="mt-1 flex flex-wrap items-center gap-3">
          <h1 className="text-xl font-bold">{project.name}</h1>
          {role && <Badge value={role} tone="blue" />}
          <Button type="button" variant="secondary" onClick={() => setTourOpen(true)}>
            How Vigil works
          </Button>
        </div>
        {project.description && <p className="text-sm text-slate-500">{project.description}</p>}
        <div className="mt-2 flex flex-wrap items-center gap-3 text-sm">
          {safeRepoUrl && (
            <a
              href={safeRepoUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-indigo-600 hover:underline"
            >
              GitHub
            </a>
          )}
          {role === 'admin' && !editingRepo && (
            <button type="button" onClick={beginRepoEdit} className="text-slate-600 hover:underline">
              Edit repository URL
            </button>
          )}
        </div>
        {role === 'admin' && editingRepo && (
          <div className="mt-3 max-w-2xl space-y-2 rounded-md border border-slate-200 bg-white p-3">
            <label className="block text-sm font-medium text-slate-700">
              GitHub repository URL
              <input
                className={`${inputClass} mt-1`}
                type="url"
                placeholder="https://github.com/owner/repo"
                value={repoDraft}
                onChange={(event) => setRepoDraft(event.target.value)}
              />
            </label>
            <ErrorBox message={repoError} />
            <div className="flex flex-wrap gap-2">
              <Button type="button" onClick={() => saveRepo()} disabled={savingRepo}>Save</Button>
              <Button type="button" variant="secondary" onClick={() => setEditingRepo(false)} disabled={savingRepo}>
                Cancel
              </Button>
              <Button type="button" variant="secondary" onClick={() => saveRepo('')} disabled={savingRepo || !project.repoUrl}>
                Clear
              </Button>
            </div>
          </div>
        )}
      </div>

      <nav className="flex gap-1 overflow-x-auto whitespace-nowrap border-b border-slate-200">
        {tabs.map((tab) => (
          <NavLink
            key={tab.label}
            to={tab.to}
            end={tab.end}
            className={({ isActive }) =>
              `-mb-px border-b-2 px-3 py-2 text-sm font-medium ${
                isActive
                  ? 'border-indigo-600 text-indigo-600'
                  : 'border-transparent text-slate-500 hover:text-slate-700'
              }`
            }
          >
            {tab.label}
          </NavLink>
        ))}
      </nav>

      <Outlet context={{ project, projectId, role, reload }} />
      {tourOpen && <GuidedTour onClose={() => setTourOpen(false)} />}
    </div>
  );
}
