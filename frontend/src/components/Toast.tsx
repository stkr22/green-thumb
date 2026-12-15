// Minimal toast context. API errors from TanStack Query are routed here via a
// module-level bridge so the QueryClient (created outside React) can raise
// toasts without prop drilling.

import { createContext, useContext, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { X } from 'lucide-react';

type ToastKind = 'error' | 'success';

interface ToastAction {
  label: string;
  onClick: () => void;
}

interface Toast {
  id: number;
  kind: ToastKind;
  message: string;
  action?: ToastAction;
}

interface ToastContextValue {
  notify: (message: string, kind?: ToastKind, action?: ToastAction) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

let bridge: ((message: string, kind: ToastKind) => void) | null = null;

/** Used by the QueryClient error handlers outside the React tree. */
export function notifyFromOutside(message: string, kind: ToastKind = 'error'): void {
  bridge?.(message, kind);
}

export function useToast(): ToastContextValue {
  const context = useContext(ToastContext);
  if (!context) throw new Error('useToast must be used inside ToastProvider');
  return context;
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const nextId = useRef(1);

  const notify = (message: string, kind: ToastKind = 'success', action?: ToastAction) => {
    const id = nextId.current++;
    setToasts((current) => [...current, { id, kind, message, action }]);
    // Toasts with an action (e.g. Undo) stay longer so users can react.
    setTimeout(() => setToasts((current) => current.filter((toast) => toast.id !== id)), action ? 8000 : 5000);
  };

  useEffect(() => {
    bridge = (message, kind) => notify(message, kind);
    return () => {
      bridge = null;
    };
  }, [notify]);

  // Stable across renders thanks to the React Compiler, so consumers don't re-render.
  const value = { notify };

  return (
    <ToastContext.Provider value={value}>
      {children}
      {/* A live region so screen readers announce toasts; errors interrupt.
          On phones they sit just above the bottom nav, where the thumb already
          is when Undo matters most; on desktop, top right out of the way. */}
      <div
        aria-live="polite"
        className="fixed inset-x-3 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-50 flex flex-col-reverse gap-2 md:inset-x-auto md:bottom-auto md:right-6 md:top-6 md:w-96 md:flex-col"
      >
        {toasts.map((toast) => (
          <div
            key={toast.id}
            role={toast.kind === 'error' ? 'alert' : 'status'}
            className={`flex items-center justify-between gap-2 rounded-2xl py-2.5 pl-4 pr-2 text-sm shadow-xl ${
              toast.kind === 'error' ? 'bg-overdue text-surface' : 'bg-inverse text-on-inverse'
            }`}
          >
            <span className="flex-1">{toast.message}</span>
            {toast.action && (
              <button
                type="button"
                className="shrink-0 rounded-full px-3 py-1 font-semibold underline-offset-2 hover:underline"
                onClick={() => {
                  toast.action?.onClick();
                  setToasts((current) => current.filter((item) => item.id !== toast.id));
                }}
              >
                {toast.action.label}
              </button>
            )}
            <button
              type="button"
              aria-label="Dismiss"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full opacity-70 hover:opacity-100"
              onClick={() => setToasts((current) => current.filter((item) => item.id !== toast.id))}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}
