import { Link } from 'react-router-dom';
import Logo from '../components/Logo.jsx';
import useDocumentTitle from '../hooks/useDocumentTitle.js';

export default function NotFound() {
  useDocumentTitle('Page not found');
  return (
    <main className="mx-auto flex min-h-[70dvh] max-w-lg flex-col items-center justify-center px-4 text-center">
      <Logo className="mb-5"/>
      <p className="text-sm text-muted">404</p>
      <h1 className="mt-2 text-[1.8667rem] font-semibold tracking-[-0.01em]">Page not found</h1>
      <p className="mt-2 text-sm text-muted">The page you requested does not exist.</p>
      <Link to="/projects" className="primary-button mt-5 inline-flex h-11 items-center rounded-md px-3 text-sm font-medium text-white">
        Back to projects
      </Link>
    </main>
  );
}
