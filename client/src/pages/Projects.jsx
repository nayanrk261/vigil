import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { createProject, idOf, listProjects } from '../api/index.js';
import { useAuth } from '../auth/AuthContext.jsx';
import { Badge, Button, Card, EmptyState, ErrorBox, Skeleton, inputClass } from '../components/ui.jsx';
import { showToast } from '../components/toast.js';
import useDocumentTitle from '../hooks/useDocumentTitle.js';

export default function Projects() {
  useDocumentTitle('Projects');
  const { user } = useAuth();
  const [projects, setProjects] = useState(null);
  const [error, setError] = useState('');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [repoUrl, setRepoUrl] = useState('');
  const [creating, setCreating] = useState(false);

  async function load() {
    try {
      setProjects(await listProjects());
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function handleCreate(event) {
    event.preventDefault();
    setError('');
    setCreating(true);
    try {
      await createProject({
        name,
        description: description || undefined,
        repoUrl: repoUrl || undefined,
      });
      setName('');
      setDescription('');
      setRepoUrl('');
      await load();
      showToast('Project created');
    } catch (err) {
      setError(err.message);
      showToast(err.details?.[0]?.message || err.message, 'error');
    } finally {
      setCreating(false);
    }
  }

  function myRole(project) {
    const member = project.members.find((entry) => idOf(entry.user) === user.id);
    return member?.role;
  }

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-bold">Projects</h1>
      <ErrorBox message={error} />

      <Card title="New project">
        <form onSubmit={handleCreate} className="grid gap-3 md:grid-cols-2">
          <label className="text-sm font-medium text-slate-700">
            Project name
            <input
              className={`${inputClass} mt-1`}
              value={name}
              onChange={(event) => setName(event.target.value)}
              required
            />
          </label>
          <label className="text-sm font-medium text-slate-700">
            Description (optional)
            <input
              className={`${inputClass} mt-1`}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
            />
          </label>
          <label className="text-sm font-medium text-slate-700 md:col-span-2">
            GitHub repository URL (optional)
            <input
              className={`${inputClass} mt-1`}
              type="url"
              placeholder="https://github.com/owner/repo"
              value={repoUrl}
              onChange={(event) => setRepoUrl(event.target.value)}
            />
            <span className="mt-1 block text-xs font-normal text-slate-500">
              https://github.com/owner/repo
            </span>
          </label>
          <Button type="submit" disabled={creating}>
            {creating ? 'Creating...' : 'Create'}
          </Button>
        </form>
      </Card>

      {projects === null ? (
        <Skeleton rows={3} />
      ) : projects.length === 0 ? (
        <Card>
          <EmptyState>
            A project is a shared workspace for services, incidents, alerts, and teammates.
            Use the prominent form above to create your first project.
          </EmptyState>
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {projects.map((project) => {
            const safeRepoUrl = typeof project.repoUrl === 'string'
              && project.repoUrl.startsWith('https://github.com/')
              ? project.repoUrl
              : null;
            return (
              <Card key={project.id} className="h-full transition hover:border-indigo-300">
                <div className="mb-1 flex items-center justify-between">
                  <Link className="font-semibold hover:text-indigo-600" to={`/projects/${project.id}`}>
                    {project.name}
                  </Link>
                  {myRole(project) && <Badge value={myRole(project)} tone="blue" />}
                </div>
                <p className="text-sm text-slate-500">{project.description || 'No description'}</p>
                {safeRepoUrl && (
                  <a
                    href={safeRepoUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-2 inline-block text-xs text-indigo-600 hover:underline"
                  >
                    GitHub repository
                  </a>
                )}
                <p className="mt-3 text-xs text-slate-400">
                  {project.members.length} member{project.members.length === 1 ? '' : 's'}
                </p>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
