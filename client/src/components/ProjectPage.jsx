import { Plus, X } from 'lucide-react';
import { Button } from './ui.jsx';

export function PageHeading({ title, description, children }) {
  return <header className="page-heading">
    <div><h1>{title}</h1><p>{description}</p></div>
    {children}
  </header>;
}

export function PanelToggle({ label, open, onChange, controls }) {
  const Icon = open ? X : Plus;
  return <Button type="button" variant={open ? 'secondary' : 'primary'}
    aria-expanded={open} aria-controls={controls} onClick={() => onChange(!open)}>
    <Icon size={18}/>{open ? 'Cancel' : label}
  </Button>;
}

export function ProjectSection({ title, description, children, id }) {
  return <section className="project-section" id={id}>
    <div><h2>{title}</h2><p>{description}</p></div>
    <div className="min-w-0">{children}</div>
  </section>;
}
