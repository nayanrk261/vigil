import { useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { addMember, changeMemberRole, idOf, removeMember } from '../api/index.js';
import { useAuth } from '../auth/AuthContext.jsx';
import { Button, Card, ErrorBox, inputClass } from '../components/ui.jsx';

const ROLES = ['admin', 'developer', 'lead'];

export default function Members() {
  const { project, projectId, role, reload } = useOutletContext();
  const { user } = useAuth();
  const isAdmin = role === 'admin';
  const [email, setEmail] = useState('');
  const [newRole, setNewRole] = useState('developer');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function run(action) {
    setError('');
    setBusy(true);
    try {
      await action();
      await reload();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleAdd(event) {
    event.preventDefault();
    await run(() => addMember(projectId, { email, role: newRole }));
    setEmail('');
  }

  return (
    <div className="space-y-5">
      <h2 className="text-lg font-semibold">Members</h2>
      <ErrorBox message={error} />

      {isAdmin && (
        <Card title="Add member">
          <form onSubmit={handleAdd} className="flex flex-wrap gap-3">
            <input
              className={`${inputClass} max-w-xs`}
              type="email"
              placeholder="Registered user's email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
            />
            <select
              className={`${inputClass} max-w-[10rem]`}
              value={newRole}
              onChange={(event) => setNewRole(event.target.value)}
            >
              {ROLES.map((value) => (
                <option key={value}>{value}</option>
              ))}
            </select>
            <Button type="submit" disabled={busy}>
              Add
            </Button>
          </form>
        </Card>
      )}

      <Card>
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
                  <td className="py-2">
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
                          run(() => changeMemberRole(projectId, memberId, event.target.value))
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
                              run(() => removeMember(projectId, memberId));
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
      </Card>
    </div>
  );
}