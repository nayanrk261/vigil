import { useCallback, useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useParams } from 'react-router-dom';
import { getProject, idOf } from '../api/index.js';
import { useAuth } from '../auth/AuthContext.jsx';
import { Badge, ErrorBox, Spinner } from '../components/ui.jsx';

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

  return (
    <div className="space-y-5">
      <div>
        <Link to="/projects" className="text-xs text-slate-500 hover:underline">
          ← All projects
        </Link>
        <div className="mt-1 flex items-center gap-3">
          <h1 className="text-xl font-bold">{project.name}</h1>
          {role && <Badge value={role} tone="blue" />}
        </div>
        {project.description && <p className="text-sm text-slate-500">{project.description}</p>}
      </div>

      <nav className="flex gap-1 border-b border-slate-200">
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
    </div>
  );
}