import { useEffect, useRef, useState } from 'react';
import { Button } from './ui.jsx';
import Logo from './Logo.jsx';

const STEPS = [
  ['Projects and roles', 'Use the project switcher in the header to move between projects. The tabs show the tools available to your role.'],
  ['Services and checks', 'Add an HTTP service and Vigil will check it on schedule, recording availability and response time.'],
  ['Incident lifecycle', 'Repeated failures open an incident. Teams acknowledge it, recovery moves it to monitoring, and stable recovery resolves it.'],
  ['Alerts', 'Create a webhook rule to receive notifications when incidents open, reopen or resolve.'],
  ['Dashboard', 'Use the overview to track service health, uptime, response time, and incident resolution metrics.'],
];

export default function GuidedTour({ onClose }) {
  const [step, setStep] = useState(0);
  const dialogRef = useRef(null);
  const previousFocus = useRef(null);

  useEffect(() => {
    previousFocus.current = document.activeElement;
    window.setTimeout(() => dialogRef.current?.focus(), 0);
    function handleKeyDown(event) {
      if (event.key === 'Escape') onClose();
      if (event.key !== 'Tab') return;
      const controls = [...dialogRef.current.querySelectorAll('button:not([disabled]),a[href],[tabindex]:not([tabindex="-1"])')];
      const first = controls[0];
      const last = controls.at(-1);
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      previousFocus.current?.focus?.();
    };
  }, [onClose]);

  const [title, body] = STEPS[step];

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/70 backdrop-blur-sm sm:items-center sm:p-4">
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="tour-title"
        className="max-h-dvh w-full overflow-y-auto bg-raised p-6 text-text shadow-2xl sm:max-w-lg sm:rounded-lg sm:border sm:border-border"
      >
        <div className="mb-5"><Logo size={26}/></div>
        <p className="text-xs font-medium text-muted">
          Step {step + 1} of {STEPS.length}
        </p>
        <h2 id="tour-title" className="mt-1 text-xl font-semibold">{title}</h2>
        <p className="mt-3 text-sm leading-6 text-muted">{body}</p>
        <div className="mt-6 flex items-center justify-between">
          <button type="button" onClick={onClose} className="rounded-md text-sm text-muted hover:text-text hover:underline">
            Skip
          </button>
          <div className="flex gap-2">
            <Button
              type="button"
              variant="secondary"
              disabled={step === 0}
              onClick={() => setStep((current) => current - 1)}
            >
              Back
            </Button>
            <Button
              type="button"
              onClick={() => (step === STEPS.length - 1 ? onClose() : setStep((current) => current + 1))}
            >
              {step === STEPS.length - 1 ? 'Done' : 'Next'}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
