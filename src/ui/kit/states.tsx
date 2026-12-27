import type { ReactNode } from 'react';

/** Nothing here yet: say what would fill it and offer the step. */
export function Empty({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="empty-state">
      <h2>{title}</h2>
      {children && <p>{children}</p>}
      {action}
    </div>
  );
}

/** Placeholder shapes while the first answer is on its way. */
export function Skeleton({ rows = 3, round }: { rows?: number; round?: boolean }) {
  return (
    <div className={`skeleton${round ? ' round' : ''}`} role="status">
      <span className="sr">Loading</span>
      {Array.from({ length: rows }, (_, i) => <i key={i} />)}
    </div>
  );
}

export interface Column<Row> { head: string; cell: (row: Row) => ReactNode; numeric?: boolean }

export function Table<Row>({ caption, columns, rows, rowKey }: { caption: string; columns: Column<Row>[]; rows: Row[]; rowKey: (row: Row, i: number) => string | number }) {
  return (
    <div className="table-scroll" tabIndex={0} role="region" aria-label={caption}>
      <table className="data">
        <caption className="sr">{caption}</caption>
        <thead>
          <tr>{columns.map((c) => <th key={c.head} scope="col" className={c.numeric ? 'n' : ''}>{c.head}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={rowKey(row, i)}>{columns.map((c) => <td key={c.head} className={c.numeric ? 'n' : ''}>{c.cell(row)}</td>)}</tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
