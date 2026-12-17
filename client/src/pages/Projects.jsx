import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { createProject, idOf, listProjects } from '../api/index.js';
import { useAuth } from '../auth/AuthContext.jsx';
import { Badge, Button, Card, EmptyState, ErrorBox, Spinner, inputClass } from '../components/ui.jsx';

export default function Projects() {
  const { user } = useAuth();
  const [projects, setProjects] = useState(null);
  const [error, setError] = useState('');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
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
      await createProject({ name, description: description || undefined });
      setName('');
      setDescription('');
      await load();
    } catch (err) {
      setError(err.message);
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
        <form onSubmit={handleCreate} className="flex flex-wrap gap-3">
          <input
            className={`${inputClass} max-w-xs`}
            placeholder="Project name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            required
          />
          <input
            className={`${inputClass} max-w-md`}
            placeholder="Description (optional)"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
          />
          <Button type="submit" disabled={creating}>
            {creating ? 'Creating...' : 'Create'}
          </Button>
        </form>
      </Card>

      {projects === null ? (
        <Spinner />
      ) : projects.length === 0 ? (
        <EmptyState>No projects yet. Create your first one above.</EmptyState>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {projects.map((project) => (
            <Link key={project.id} to={`/projects/${project.id}`}>
              <Card className="h-full transition hover:border-indigo-300">
                <div className="mb-1 flex items-center justify-between">
                  <h3 className="font-semibold">{project.name}</h3>
                  {myRole(project) && <Badge value={myRole(project)} tone="blue" />}
                </div>
                <p className="text-sm text-slate-500">{project.description || 'No description'}</p>
                <p className="mt-3 text-xs text-slate-400">
                  {project.members.length} member{project.members.length === 1 ? '' : 's'}
                </p>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}