import { Check, Laptop, Moon, Sun } from 'lucide-react';
import { useEffect, useState } from 'react';
import DropdownMenu, { menuItemClass } from './DropdownMenu.jsx';

const options = [['light', Sun, 'Light theme'], ['dark', Moon, 'Dark theme'], ['system', Laptop, 'Use system theme']];
function readTheme() { try { return localStorage.getItem('vigil_theme') || 'light'; } catch { return 'light'; } }
function applyTheme(mode) { const dark = mode === 'dark' || (mode === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches); document.documentElement.classList.toggle('dark', dark); document.documentElement.style.colorScheme = dark ? 'dark' : 'light'; }

export default function ThemeToggle() {
  const [theme, setTheme] = useState(readTheme);
  useEffect(() => { applyTheme(theme); const media = window.matchMedia('(prefers-color-scheme: dark)'); const sync = () => theme === 'system' && applyTheme('system'); media.addEventListener?.('change', sync); return () => media.removeEventListener?.('change', sync); }, [theme]);
  function choose(next) { setTheme(next); try { localStorage.setItem('vigil_theme', next); } catch { /* Session-only preference. */ } }
  const CurrentIcon = options.find(([value]) => value === theme)?.[1] || Sun;
  return <DropdownMenu label="Theme" menuClassName="mobile-menu-sheet" trigger={() => <span className="inline-flex h-9 w-9 items-center justify-center rounded-md text-muted hover:bg-surface-2 hover:text-text" title={`Theme: ${theme}`}><CurrentIcon size={20} aria-hidden="true"/></span>}>{({ close }) => <>{options.map(([value, Icon, label]) => <button key={value} role="menuitem" type="button" onClick={() => { choose(value); close(); }} className={menuItemClass}><Icon size={18} aria-hidden="true"/><span>{label.replace(' theme', '')}</span>{theme === value && <Check className="ml-auto text-accent" size={14} aria-hidden="true"/>}</button>)}</>}</DropdownMenu>;
}
