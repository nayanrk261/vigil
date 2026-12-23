import { Bell, ChevronDown, Gauge, GitBranch, HelpCircle, LogOut, MoreHorizontal, Server, Settings, TriangleAlert, Users } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { getSummary, idOf, listProjects } from '../api/index.js';
import { useAuth } from '../auth/AuthContext.jsx';
import DropdownMenu, { menuItemClass } from './DropdownMenu.jsx';
import GuidedTour from './GuidedTour.jsx';
import Logo from './Logo.jsx';
import ThemeToggle from './ThemeToggle.jsx';

const tabs = [
  ['', 'Overview', Gauge], ['services', 'Services', Server], ['incidents', 'Incidents', TriangleAlert],
  ['alerts', 'Alerts', Bell], ['members', 'Members', Users], ['settings', 'Settings', Settings],
];

function statusFor(project, summary) {
  if (!project || !summary) return { status: 'idle', label: 'Checking status', path: project ? `/projects/${project.id}` : '/projects' };
  const { services = 0, down = 0, openIncidents = 0 } = summary.totals || {};
  if (services === 0) return { status: 'idle', label: 'No services yet', path: `/projects/${project.id}/services` };
  if (down > 0) return { status: 'bad', label: `${down} down`, path: `/projects/${project.id}/incidents` };
  if (openIncidents > 0) return { status: 'bad', label: `${openIncidents} open incident${openIncidents === 1 ? '' : 's'}`, path: `/projects/${project.id}/incidents` };
  return { status: 'ok', label: 'All systems operational', path: `/projects/${project.id}` };
}

export default function AppLayout() {
  const { logout, user } = useAuth();
  const location = useLocation();
  const onProjects = location.pathname.replace(/\/$/, '') === '/projects';
  const [tourOpen, setTourOpen] = useState(false);
  const [project, setProject] = useState(null);
  const [projects, setProjects] = useState([]);
  const [statusSummary, setStatusSummary] = useState(null);
  const lastStatusFetch = useRef(0);
  const tabBarRef = useRef(null);
  const openTour = useCallback(() => setTourOpen(true), []);
  const setShellProject = useCallback((value) => setProject(value), []);
  const reportSummary = useCallback((summary) => setStatusSummary(summary), []);

  useEffect(() => { listProjects().then(setProjects).catch(() => {}); }, [location.pathname]);
  useEffect(() => { queueMicrotask(() => setStatusSummary(null)); lastStatusFetch.current = 0; }, [project?.id]);

  const onOverview = project && location.pathname.replace(/\/$/, '') === `/projects/${project.id}`;
  useEffect(() => {
    if (!project || onOverview || onProjects) return undefined;
    let cancelled = false;
    async function load(force = false) {
      if (document.visibilityState !== 'visible') return;
      const now = Date.now();
      if (!force && now - lastStatusFetch.current < 60000) return;
      lastStatusFetch.current = now;
      try {
        const summary = await getSummary(project.id, '24h');
        if (!cancelled) setStatusSummary(summary);
      } catch { /* Keep the status neutral if its refresh fails. */ }
    }
    load(true);
    const timer = window.setInterval(() => load(), 60000);
    const onVisibility = () => load();
    document.addEventListener('visibilitychange', onVisibility);
    return () => { cancelled = true; clearInterval(timer); document.removeEventListener('visibilitychange', onVisibility); };
  }, [onOverview, onProjects, project]);

  const liveStatus = useMemo(() => statusFor(project, statusSummary), [project, statusSummary]);
  const safeRepoUrl = typeof project?.repoUrl === 'string' && project.repoUrl.startsWith('https://github.com/') ? project.repoUrl : null;
  const openCount = statusSummary?.totals?.openIncidents || 0;
  const roleFor = (item) => item.members?.find((entry) => idOf(entry.user) === user?.id)?.role;
  useEffect(() => { tabBarRef.current?.querySelector('[aria-current="page"]')?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' }); }, [location.pathname]);
  function handleTabKeyDown(event) {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    const items = [...tabBarRef.current.querySelectorAll('a')];
    const current = items.indexOf(event.currentTarget);
    let next = current;
    if (event.key === 'ArrowLeft') next = (current - 1 + items.length) % items.length;
    if (event.key === 'ArrowRight') next = (current + 1) % items.length;
    if (event.key === 'Home') next = 0;
    if (event.key === 'End') next = items.length - 1;
    event.preventDefault();
    items[next]?.focus();
    items[next]?.click();
  }

  return <div className="min-h-screen bg-background text-text">
    <div className="bg-surface">
      <header className="h-14 sm:h-16">
        <div className="app-container flex h-full items-center">
          <Link to="/projects" className="app-logo inline-flex shrink-0"><Logo size={32} wordmarkSize={20} status={onProjects ? 'idle' : liveStatus.status}/></Link>
          {!onProjects && <><span className="mx-1.5 text-muted sm:mx-2" aria-hidden="true">/</span><DropdownMenu label="Project switcher" align="left" menuClassName="mobile-menu-sheet" trigger={({ open }) => <span className="inline-flex max-w-[8rem] items-center gap-1 rounded-md border border-transparent px-1.5 py-1.5 text-left hover:border-border hover:bg-surface-2 sm:max-w-64 sm:px-2"><span className="truncate text-base font-medium">{project?.name || 'Project'}</span><ChevronDown size={16} className={`shrink-0 text-muted transition ${open ? 'rotate-180' : ''}`}/></span>}>{({ close }) => <><Link role="menuitem" to="/projects" onClick={() => close({ restoreFocus: false })} className={menuItemClass}>All projects</Link><div className="my-1 border-t border-border"/><div className="max-h-64 overflow-y-auto">{projects.map((item) => <Link key={item.id} role="menuitem" to={`/projects/${item.id}`} onClick={() => close({ restoreFocus: false })} className={`${menuItemClass} flex items-center justify-between gap-4`}><span className="truncate">{item.name}</span><span className="text-sm capitalize text-muted">{roleFor(item)}</span></Link>)}</div></>}</DropdownMenu></>}

          <div className="ml-auto flex items-center gap-0.5">
            {!onProjects && <Link to={liveStatus.path} className="inline-flex h-9 items-center gap-2 rounded-md px-2 text-sm text-text hover:bg-surface-2" title={liveStatus.label}><span className={`h-2 w-2 rounded-full ${liveStatus.status === 'ok' ? 'bg-success' : liveStatus.status === 'bad' ? 'bg-danger' : 'bg-muted'}`}/><span className="hidden md:inline">{liveStatus.label}</span><span className="sr-only md:hidden">{liveStatus.label}</span></Link>}
            {!onProjects && <span className="mx-1 hidden h-5 w-px bg-border md:block" aria-hidden="true"/>}
            {!onProjects && safeRepoUrl && <a href={safeRepoUrl} target="_blank" rel="noopener noreferrer" className="hidden h-9 w-9 items-center justify-center rounded-md text-muted hover:bg-surface-2 hover:text-text sm:inline-flex" aria-label="Open GitHub repository" title="Open GitHub repository"><GitBranch size={20}/></a>}
            <button type="button" onClick={openTour} className="hidden h-9 w-9 items-center justify-center rounded-md text-muted hover:bg-surface-2 hover:text-text sm:inline-flex" aria-label="Help"><HelpCircle size={20}/></button>
            <ThemeToggle/>
            <span className="mx-1 hidden h-5 w-px bg-border sm:block" aria-hidden="true"/>
            <button type="button" onClick={logout} className="hidden h-9 items-center gap-1.5 rounded-md px-2 text-sm text-muted hover:bg-surface-2 hover:text-text sm:inline-flex"><LogOut size={20}/>Sign out</button>
            <div className="sm:hidden"><DropdownMenu label="More actions" menuClassName="mobile-menu-sheet" trigger={() => <span className="inline-flex h-9 w-9 items-center justify-center rounded-md text-muted hover:bg-surface-2 hover:text-text"><MoreHorizontal size={20}/></span>}>{({ close }) => <>{!onProjects && safeRepoUrl && <a role="menuitem" href={safeRepoUrl} target="_blank" rel="noopener noreferrer" className={menuItemClass} onClick={() => close()}><GitBranch size={18}/>GitHub repository</a>}<button role="menuitem" type="button" className={menuItemClass} onClick={() => { openTour(); close(); }}><HelpCircle size={18}/>Help</button><button role="menuitem" type="button" className={menuItemClass} onClick={() => { logout(); close(); }}><LogOut size={18}/>Sign out</button></>}</DropdownMenu></div>
          </div>
        </div>
      </header>

      {!onProjects && project && <div className="tab-edge-fade h-12 border-b border-border bg-surface"><nav ref={tabBarRef} className="app-container flex h-full snap-x gap-[22px] overflow-x-auto" aria-label="Project sections">{tabs.map(([path, label, Icon]) => <NavLink key={label} end={!path} to={`/projects/${project.id}${path ? `/${path}` : ''}`} onKeyDown={handleTabKeyDown} className={({ isActive }) => `group relative inline-flex h-full min-h-11 shrink-0 snap-start items-center gap-1.5 whitespace-nowrap text-[15px] outline-none transition focus-visible:shadow-[inset_0_0_0_2px_var(--accent)] ${isActive ? 'font-medium text-text after:absolute after:inset-x-0 after:bottom-[-1px] after:h-0.5 after:bg-accent' : 'font-normal text-muted hover:text-text'}`}><Icon size={16} strokeWidth={1.75} className="group-hover:text-text group-aria-[current=page]:text-accent"/><span>{label}</span>{label === 'Incidents' && openCount > 0 && <span className="inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-danger/15 px-1 text-[11px] font-medium text-danger">{openCount}</span>}</NavLink>)}</nav></div>}
    </div>

    <main className="app-container min-h-[calc(100dvh-112px)] py-5"><Outlet context={{ openTour, setShellProject, reportSummary }}/></main>
    {tourOpen && <GuidedTour onClose={() => setTourOpen(false)}/>}
  </div>;
}
