import { useEffect, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { deleteDemoData, updateProject } from '../api/index.js';
import { useAuth } from '../auth/AuthContext.jsx';
import { Button, ErrorBox, inputClass } from '../components/ui.jsx';
import { showToast } from '../components/toast.js';
import useDocumentTitle from '../hooks/useDocumentTitle.js';

export default function Settings() {
  useDocumentTitle('Settings');
  const { project, projectId, role, reload, refreshProjectData, hasDemoData } = useOutletContext();
  const { user, logout } = useAuth();
  const isAdmin = role === 'admin';
  const [repoUrl, setRepoUrl] = useState(project.repoUrl || '');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [removing, setRemoving] = useState(false);

  useEffect(() => { queueMicrotask(() => setRepoUrl(project.repoUrl || '')); }, [project.repoUrl]);

  async function save(event) {
    event.preventDefault(); setSaving(true); setError('');
    try { await updateProject(projectId, { repoUrl }); await reload(); showToast(repoUrl ? 'Repository URL saved' : 'Repository URL cleared'); }
    catch (err) { const message = err.details?.[0]?.message || err.message; setError(message); showToast(message, 'error'); }
    finally { setSaving(false); }
  }

  async function removeDemo() {
    if (!window.confirm('Remove all demo services, checks, and incidents?')) return;
    setRemoving(true); setError('');
    try { await deleteDemoData(projectId); await refreshProjectData(); showToast('Demo data removed'); }
    catch (err) { setError(err.message); showToast(err.message, 'error'); }
    finally { setRemoving(false); }
  }

  return <div className="divide-y divide-border rounded-lg border border-border bg-surface">
    <section className="p-4"><h2 className="text-[15px] font-semibold">Account</h2><dl className="mt-4 grid gap-3 text-sm sm:grid-cols-[9rem_1fr]"><dt className="text-muted">Email</dt><dd className="min-w-0 truncate" title={user?.email}>{user?.email}</dd><dt className="text-muted">Role</dt><dd className="capitalize">{role || 'Member'}</dd></dl><Button type="button" variant="secondary" className="mt-4" onClick={logout}>Sign out</Button></section>
    {isAdmin && <section className="p-4"><h2 className="text-[15px] font-semibold">Repository</h2><p className="mt-1 text-sm text-muted">Link this project to its GitHub repository.</p><form onSubmit={save} className="mt-4 max-w-xl"><label htmlFor="settings-repo" className="text-xs font-medium text-muted">GitHub repository URL</label><div className="mt-1.5 flex gap-2"><input id="settings-repo" className={inputClass} type="url" placeholder="https://github.com/owner/repo" value={repoUrl} onChange={(event) => setRepoUrl(event.target.value)}/><Button type="submit" className="h-9" disabled={saving}>{saving ? 'Saving...' : 'Save'}</Button></div></form></section>}
    {isAdmin && hasDemoData && <section className="p-4"><h2 className="text-[15px] font-semibold">Demo data</h2><p className="mt-1 text-sm text-muted">Remove the sample services, checks, and incidents from this project.</p><Button type="button" variant="danger" className="mt-4" onClick={removeDemo} disabled={removing}>{removing ? 'Removing...' : 'Remove demo data'}</Button></section>}
    {error && <div className="p-4"><ErrorBox message={error}/></div>}
  </div>;
}
