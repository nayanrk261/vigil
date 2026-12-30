import { useEffect, useState } from 'react';

export default function ToastViewport() {
  const [toasts, setToasts] = useState([]);

  useEffect(() => {
    function addToast(event) {
      const id = `${Date.now()}-${Math.random()}`;
      setToasts((current) => [...current, { id, ...event.detail }]);
      window.setTimeout(() => {
        setToasts((current) => current.filter((toast) => toast.id !== id));
      }, 4000);
    }
    window.addEventListener('vigil:toast', addToast);
    return () => window.removeEventListener('vigil:toast', addToast);
  }, []);

  return (
    <div className="fixed right-4 top-4 z-50 w-[calc(100%-2rem)] max-w-sm space-y-2" aria-live="polite">
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className={`fade-in rounded-lg border bg-raised px-4 py-3 text-sm text-text shadow-lg ${
            toast.tone === 'error'
              ? 'border-danger/35'
              : 'border-success/35'
          }`}
        >
          {toast.message}
        </div>
      ))}
    </div>
  );
}
