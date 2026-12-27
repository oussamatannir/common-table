import { useEffect, useId, useRef, type ReactNode } from 'react';
import { Close } from './icons.tsx';

export interface DialogProps { open: boolean; onClose: () => void; title: string; children: ReactNode; className?: string }

/** Native modal dialog: traps focus and closes on Escape; focus returns to what opened it. */
export function Dialog({ open, onClose, title, children, className = 'dialog' }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const id = useId();
  useEffect(() => {
    const d = ref.current!;
    if (open && !d.open) {
      opener.current = document.activeElement as HTMLElement | null;
      d.showModal();
    } else if (!open && d.open) {
      d.close();
      opener.current?.focus();
    }
  }, [open]);
  return (
    <dialog
      ref={ref}
      className={className}
      aria-labelledby={id}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="dialog-body">
        <header>
          <h2 id={id}>{title}</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <Close />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  );
}

/** A panel from the right edge. Same behaviour as Dialog. */
export function Drawer(props: Omit<DialogProps, 'className'>) {
  return <Dialog {...props} className="drawer" />;
}
