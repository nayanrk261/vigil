import { useEffect, useRef, useState } from 'react';
import { Button } from './ui.jsx';

const STEPS = [
  ['Projects and roles', 'Projects group services, incidents, alerts, and members. Admins manage configuration; leads and developers handle incidents.'],
  ['Services and checks', 'Add an HTTP service and Vigil will check it on schedule, recording availability and response time.'],
  ['Incident lifecycle', 'Repeated failures open an incident. Teams acknowledge it, recovery moves it to monitoring, and stable recovery resolves it.'],
  ['Alerts', 'Alert rules notify a webhook or email when incidents open, reopen, or resolve.'],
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
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      previousFocus.current?.focus?.();
    };
  }, [onClose]);

  const [title, body] = STEPS[step];

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/50 p-4">
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="tour-title"
        className="w-full max-w-lg rounded-lg bg-white p-6 shadow-xl"
      >
        <p className="text-xs font-medium uppercase tracking-wide text-indigo-600">
          Step {step + 1} of {STEPS.length}
        </p>
        <h2 id="tour-title" className="mt-1 text-xl font-semibold">{title}</h2>
        <p className="mt-3 text-sm leading-6 text-slate-600">{body}</p>
        <div className="mt-6 flex items-center justify-between">
          <button type="button" onClick={onClose} className="text-sm text-slate-500 hover:underline">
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
