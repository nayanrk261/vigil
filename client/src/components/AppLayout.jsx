import { useCallback, useState } from 'react';
import { Link, Outlet, useMatch } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext.jsx';
import GuidedTour from './GuidedTour.jsx';
import { Button } from './ui.jsx';

export default function AppLayout() {
  const { user, logout } = useAuth();
  const projectMatch = useMatch('/projects/:projectId/*');
  const [tourOpen, setTourOpen] = useState(false);
  const openTour = useCallback(() => setTourOpen(true), []);

  return (
    <div className="min-h-screen">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
          <Link to="/projects" className="text-lg font-bold text-indigo-600">
            Vigil
          </Link>
          <div className="flex items-center gap-3 text-sm text-slate-600">
            <span className="max-w-48 truncate" title={user?.email}>{user?.email}</span>
            {projectMatch && (
              <button
                type="button"
                onClick={openTour}
                className="rounded-sm text-slate-500 hover:text-slate-700 hover:underline focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2"
              >
                Help
              </button>
            )}
            <Button variant="secondary" onClick={logout}>
              Log out
            </Button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6">
        <Outlet context={{ openTour }} />
      </main>
      {tourOpen && <GuidedTour onClose={() => setTourOpen(false)} />}
    </div>
  );
}
