import type { ReactNode } from 'react';

/** What just happened. Keep it mounted and change its content so screen readers hear it. */
export function Notice({ tone = 'info', title, children, actions }: { tone?: 'info' | 'done' | 'refused'; title: string; children?: ReactNode; actions?: ReactNode }) {
  return (
    <div className={`notice notice-${tone}`} role="status">
      <strong>{title}</strong>
      {children && <p>{children}</p>}
      {actions && <div className="notice-actions">{actions}</div>}
    </div>
  );
}
