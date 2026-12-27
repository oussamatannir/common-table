import { tokenize } from './sql.ts';

/** SQL with light colouring, on ink. */
export function SqlView({ sql, label = 'SQL' }: { sql: string; label?: string }) {
  return (
    <pre className="sql" tabIndex={0} aria-label={label}>
      <code>
        {tokenize(sql).map((t, i) => (t.kind === 'text' ? t.text : <span key={i} className={`sql-${t.kind}`}>{t.text}</span>))}
      </code>
    </pre>
  );
}
