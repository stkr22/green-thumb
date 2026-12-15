// In-app confirmation dialog, used rather than window.confirm(): the native
// prompt ignores the app's look (and dark mode), shows the page origin as its
// title and can't explain a consequence beside a clearly labelled button. Callers keep the
// one-line shape: `if (await confirm({...})) doIt()`.

import { createContext, useContext, useRef, useState } from 'react';
import type { ReactNode } from 'react';

import { Modal } from './Modal';

interface ConfirmOptions {
  title: string;
  message: ReactNode;
  /** Names the action, e.g. "Delete plant"; never a bare "OK". */
  confirmLabel: string;
}

type Confirm = (options: ConfirmOptions) => Promise<boolean>;

const ConfirmContext = createContext<Confirm | null>(null);

export function useConfirm(): Confirm {
  const confirm = useContext(ConfirmContext);
  if (!confirm) throw new Error('useConfirm must be used inside ConfirmProvider');
  return confirm;
}

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [options, setOptions] = useState<ConfirmOptions | null>(null);
  const resolveRef = useRef<((answer: boolean) => void) | null>(null);

  const settle = (answer: boolean) => {
    resolveRef.current?.(answer);
    resolveRef.current = null;
    setOptions(null);
  };

  const confirm: Confirm = (next) => {
    // A second prompt while one is open answers the first with "no".
    resolveRef.current?.(false);
    setOptions(next);
    return new Promise((resolve) => {
      resolveRef.current = resolve;
    });
  };

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      <Modal title={options?.title ?? ''} open={options !== null} onClose={() => settle(false)}>
        <div className="text-sm text-muted">{options?.message}</div>
        <div className="mt-6 flex flex-wrap justify-end gap-2">
          <button type="button" className="btn-secondary" onClick={() => settle(false)}>
            Cancel
          </button>
          <button type="button" className="btn-destructive" onClick={() => settle(true)}>
            {options?.confirmLabel}
          </button>
        </div>
      </Modal>
    </ConfirmContext.Provider>
  );
}
