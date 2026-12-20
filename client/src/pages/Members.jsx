import { useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { addMember, changeMemberRole, idOf, removeMember } from '../api/index.js';
import { useAuth } from '../auth/AuthContext.jsx';
import { Button, Card, ErrorBox, inputClass } from '../components/ui.jsx';
import { showToast } from '../components/toast.js';
import useDocumentTitle from '../hooks/useDocumentTitle.js';

const ROLES = ['admin', 'developer', 'lead'];

export default function Members() {
  useDocumentTitle('Members');
  const { project, projectId, role, reload } = useOutletContext();
  const { user } = useAuth();
  const isAdmin = role === 'admin';
  const [email, setEmail] = useState('');
  const [newRole, setNewRole] = useState('developer');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function run(action, successMessage) {
    setError('');
    setBusy(true);
    try {
      await action();
      await reload();
      if (successMessage) showToast(successMessage);
    } catch (err) {
      setError(err.message);
      showToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  async function handleAdd(event) {
    event.preventDefault();
    await run(() => addMember(projectId, { email, role: newRole }), 'Member added');
    setEmail('');
  }

  return (
    <div className="space-y-5">
      <h2 className="text-lg font-semibold">Members</h2>
      <p className="text-sm text-slate-500">Manage project access and each teammate’s role.</p>
      <ErrorBox message={error} />

      {isAdmin && (
        <Card title="Add member">
          <form onSubmit={handleAdd} className="flex flex-wrap items-end gap-3">
            <label className="w-full max-w-xs text-sm font-medium text-slate-700">
              Registered user email
            <input
              className={`${inputClass} mt-1`}
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
            />
            </label>
            <label className="w-full max-w-[10rem] text-sm font-medium text-slate-700">
              Role
            <select
              className={`${inputClass} mt-1`}
              value={newRole}
              onChange={(event) => setNewRole(event.target.value)}
            >
              {ROLES.map((value) => (
                <option key={value}>{value}</option>
              ))}
            </select>
            </label>
            <Button type="submit" disabled={busy}>
              Add
            </Button>
          </form>
        </Card>
      )}

      <Card>
        <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="text-xs uppercase text-slate-500">
            <tr>
              <th className="pb-2">Email</th>
              <th className="pb-2">Role</th>
              {isAdmin && <th className="pb-2" />}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {project.members.map((member) => {
              const memberId = idOf(member.user);
              const isMe = memberId === user.id;
              return (
                <tr key={memberId}>
                  <td className="max-w-64 truncate py-2" title={member.user?.email || memberId}>
                    {member.user?.email || memberId}
                    {isMe && <span className="ml-2 text-xs text-slate-400">(you)</span>}
                  </td>
                  <td className="py-2">
                    {isAdmin && !isMe ? (
                      <select
                        className="rounded-md border border-slate-300 bg-white px-2 py-1 text-sm"
                        value={member.role}
                        disabled={busy}
                        onChange={(event) =>
                          run(() => changeMemberRole(projectId, memberId, event.target.value), 'Member role updated')
                        }
                      >
                        {ROLES.map((value) => (
                          <option key={value}>{value}</option>
                        ))}
                      </select>
                    ) : (
                      member.role
                    )}
                  </td>
                  {isAdmin && (
                    <td className="py-2 text-right">
                      {!isMe && (
                        <Button
                          variant="secondary"
                          disabled={busy}
                          onClick={() => {
                            if (window.confirm('Remove this member?')) {
                              run(() => removeMember(projectId, memberId), 'Member removed');
                            }
                          }}
                        >
                          Remove
                        </Button>
                      )}
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
        </div>
      </Card>
    </div>
  );
}
