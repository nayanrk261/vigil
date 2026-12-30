import { ArrowLeft } from 'lucide-react';
import { Link } from 'react-router-dom';
import IncidentStory from './IncidentStory.jsx';
import Logo from './Logo.jsx';
import ThemeToggle from './ThemeToggle.jsx';

export default function AuthLayout({ title, children }) {
  return <div className="flex min-h-[100dvh] flex-col bg-background text-text">
    <header className="shrink-0"><div className="mx-auto flex h-16 w-full max-w-[1200px] items-center justify-between gap-4 px-4 sm:px-6"><Link to="/"><Logo size={32} wordmarkSize={21}/></Link><div className="flex items-center gap-1"><Link to="/" className="inline-flex min-h-11 items-center gap-1.5 rounded-md px-2.5 text-sm text-muted hover:bg-surface-2 hover:text-text"><ArrowLeft size={16}/>Back to home</Link><ThemeToggle/></div></div></header>
    <main className="mx-auto flex w-full max-w-[1200px] flex-1 flex-col justify-center px-5 py-4 sm:px-8">
      <section className="auth-banner mx-auto w-full max-w-[720px] rounded-xl border border-white/[.08] bg-[#0b0b10] p-6 text-[#f4f4f5]">
        <h2 className="text-center text-2xl font-semibold tracking-[-.02em]">Know before your users do.</h2>
        <div className="mt-6"><IncidentStory/></div>
      </section>
      <section className="mx-auto mt-8 w-full max-w-[400px]"><h1 className="text-[28px] font-semibold tracking-[-.02em]">{title}</h1><div className="mt-7">{children}</div></section>
    </main>
    <footer className="mx-auto flex min-h-16 w-[calc(100%-2.5rem)] max-w-[400px] items-center justify-between gap-4 text-xs text-muted"><span>(c) 2026 Vigil</span><a href="https://github.com/nayanrk261/vigil" target="_blank" rel="noopener noreferrer" className="hover:text-text">GitHub</a></footer>
  </div>;
}
