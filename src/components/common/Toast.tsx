import React, { useEffect, useState, useRef } from 'react';
import { X } from 'lucide-react';
import type { ToastEventDetail } from '../../utils/toast';

interface ToastItem {
  id: number;
  message: string;
}

/**
 * Minimal on-theme notification toast (aria-live="polite").
 * Adapts to Night Study, Paper, and Amber CRT via semantic CSS tokens.
 */
export const ToastContainer: React.FC = () => {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const idCounterRef = useRef(0);
  const timersRef = useRef<Map<number, number>>(new Map());

  useEffect(() => {
    const timers = timersRef.current;

    const handleToast = (e: Event) => {
      const custom = e as CustomEvent<ToastEventDetail>;
      const message = custom.detail?.message;
      if (!message) return;
      const duration = custom.detail?.durationMs ?? 3400;
      const id = ++idCounterRef.current;

      setToasts((prev) => [...prev.slice(-2), { id, message }]);

      const timer = window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
        timers.delete(id);
      }, duration);
      timers.set(id, timer);
    };

    window.addEventListener('rvp:toast', handleToast);
    return () => {
      window.removeEventListener('rvp:toast', handleToast);
      timers.forEach((t) => window.clearTimeout(t));
      timers.clear();
    };
  }, []);

  const dismiss = (id: number) => {
    const timer = timersRef.current.get(id);
    if (timer) {
      window.clearTimeout(timer);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  return (
    <div
      aria-live="polite"
      aria-atomic="true"
      className="fixed bottom-5 right-5 z-[80] flex flex-col gap-2 max-w-sm pointer-events-none"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          role="status"
          className="pointer-events-auto flex items-start justify-between gap-3 px-4 py-3 rounded border border-academic-amber/70 bg-paper-bg-elevated text-ink-primary shadow-xl font-mono text-xs animate-modal-reveal"
        >
          <div className="flex items-start space-x-2">
            <span className="text-academic-amber font-bold select-none">§</span>
            <span className="leading-relaxed">{toast.message}</span>
          </div>
          <button
            onClick={() => dismiss(toast.id)}
            aria-label="Dismiss notification"
            className="text-ink-muted hover:text-ink-primary transition-colors cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
};
