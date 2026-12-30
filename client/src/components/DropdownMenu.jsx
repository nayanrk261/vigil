import { useEffect, useRef, useState } from 'react';

export default function DropdownMenu({ label, trigger, children, align = 'right', className = '', menuClassName = '' }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);
  const triggerRef = useRef(null);
  const menuRef = useRef(null);

  function items() {
    return [...(menuRef.current?.querySelectorAll('[role="menuitem"]') || [])].filter((item) => !item.disabled);
  }

  function close({ restoreFocus = true } = {}) {
    setOpen(false);
    if (restoreFocus) queueMicrotask(() => triggerRef.current?.focus());
  }

  function dismiss() {
    setOpen(false);
  }

  function openAndFocus(position = 'first') {
    setOpen(true);
    queueMicrotask(() => {
      const available = items();
      (position === 'last' ? available.at(-1) : available[0])?.focus();
    });
  }

  useEffect(() => {
    if (!open) return undefined;
    function onPointerDown(event) {
      if (!rootRef.current?.contains(event.target)) close({ restoreFocus: false });
    }
    function onKeyDown(event) {
      if (event.key === 'Escape') close();
    }
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  function onTriggerKeyDown(event) {
    if (event.key === 'ArrowDown' || event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      openAndFocus('first');
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      openAndFocus('last');
    }
  }

  function onMenuKeyDown(event) {
    const available = items();
    const current = available.indexOf(document.activeElement);
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      available[(current + 1) % available.length]?.focus();
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      available[(current - 1 + available.length) % available.length]?.focus();
    } else if (event.key === 'Home') {
      event.preventDefault(); available[0]?.focus();
    } else if (event.key === 'End') {
      event.preventDefault(); available.at(-1)?.focus();
    }
  }

  return <div ref={rootRef} className={`relative ${className}`}>
    <button ref={triggerRef} type="button" aria-label={label} aria-haspopup="menu" aria-expanded={open} onClick={() => open ? close({ restoreFocus: false }) : openAndFocus()} onKeyDown={onTriggerKeyDown} className="focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-background">{trigger({ open })}</button>
    {open && <div ref={menuRef} role="menu" aria-label={label} onKeyDown={onMenuKeyDown} className={`absolute top-[calc(100%+.5rem)] z-50 min-w-52 max-h-[min(70dvh,28rem)] overflow-y-auto rounded-lg border border-border bg-raised p-1.5 text-sm text-text shadow-xl ${align === 'left' ? 'left-0' : 'right-0'} ${menuClassName}`}>{children({ close: dismiss })}</div>}
  </div>;
}

export const menuItemClass = 'flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm text-text outline-none hover:bg-surface-2 focus:bg-surface-2 focus-visible:ring-2 focus-visible:ring-accent';
