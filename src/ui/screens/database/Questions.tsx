import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import type { DbErrorShape, Question, Table } from '../../../contract.ts';
import { isDbError, useAction, useWrite } from '../../data.ts';
import { Button, Empty, Skeleton } from '../../kit/index.ts';
import { tokenize } from '../../kit/sql.ts';
import './database.css';

/** What each refusal usually means in this box, after PostgreSQL's own words. */
const HELP: Record<string, string> = {
  '42501': 'The question box runs as app_reader, which can only look, and cannot read message text.',
  '25006': 'The question box is a read-only transaction, so nothing can be changed here.',
  '42601': 'Only one query can run here, starting with select or with. Changes and settings are not accepted.',
  '42P01': 'There is no table or view by that name. The Map screen lists the tables.',
  '42703': 'There is no column by that name. The Map screen lists the columns of each table.',
  '57014': 'Add a limit or a narrower condition and run it again.',
};

export default function Questions() {
  const questions = useAction('questions', {}, { silent: true });
  if (!questions.data) {
    if (questions.error) return <Empty title="The questions cannot be loaded" action={<Button onClick={questions.refetch}>Try again</Button>}>{questions.error.message}</Empty>;
    return <Skeleton rows={6} />;
  }
  return <Desk questions={questions.data} />;
}

function Desk({ questions }: { questions: Question[] }) {
  const ask = useWrite('ask');
  const [id, setId] = useState(questions[0]!.id);
  const [sql, setSql] = useState(questions[0]!.sql);
  const [answer, setAnswer] = useState<{ table?: Table; error?: DbErrorShape; ms?: number } | null>(null);
  const latest = useRef(0);
  const out = useRef<HTMLElement>(null);
  const question = questions.find((q) => q.id === id)!;
  const edited = sql !== question.sql;

  async function run(text: string) {
    const mine = ++latest.current;
    try {
      const { data, ms } = await ask.run({ sql: text });
      if (mine === latest.current) setAnswer({ table: data, ms });
    } catch (e) {
      if (mine === latest.current) setAnswer({ error: isDbError(e) ? e : { code: 'UI', message: String(e), sql: [] } });
    }
    if (mine === latest.current) out.current?.querySelector('.results')?.scrollTo(0, 0);
  }

  useEffect(() => void run(questions[0]!.sql), []);

  function choose(q: Question) {
    setId(q.id);
    setSql(q.sql);
    setAnswer(null);
    void run(q.sql);
    if (matchMedia('(max-width: 900px)').matches) requestAnimationFrame(() => out.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }));
  }

  function keys(e: KeyboardEvent) {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      void run(sql);
    }
  }

  return (
    <div className="questions-screen" onKeyDown={keys}>
      <nav aria-label="Questions">
        <h1>Questions</h1>
        <ul>
          {questions.map((q) => (
            <li key={q.id}>
              <button type="button" aria-current={q.id === id ? 'true' : undefined} onClick={() => choose(q)}>{q.question}</button>
            </li>
          ))}
        </ul>
      </nav>

      <section className="desk" ref={out} aria-label="Query and answer">
        <h2>{question.question}</h2>
        <div className="editor">
          <pre aria-hidden="true">
            <code>
              {tokenize(sql).map((t, i) => (t.kind === 'text' ? t.text : <span key={i} className={`sql-${t.kind}`}>{t.text}</span>))}
              {'\n'}
            </code>
          </pre>
          <textarea value={sql} onChange={(e) => setSql(e.target.value)} aria-label="SQL, editable. Press Control and Enter to run it." spellCheck={false} autoCapitalize="off" autoCorrect="off" />
        </div>
        <div className="run-row">
          <Button variant="press" onClick={() => run(sql)} aria-disabled={ask.busy}>{ask.busy ? 'Running' : 'Run query'}</Button>
          {edited && <Button onClick={() => { setSql(question.sql); void run(question.sql); }}>Put the original back</Button>}
          <p>Ctrl+Enter runs. Read-only, at most 200 rows and 3 seconds.</p>
          {answer?.table && (
            <p className="row-count" role="status">
              {answer.table.rows.length} {answer.table.rows.length === 1 ? 'row' : 'rows'}{answer.table.rows.length === 200 ? ', cut off at 200' : ''} in {Math.max(1, Math.round(answer.ms ?? 0))} ms
            </p>
          )}
        </div>
        {answer?.error ? (
          <div className="notice notice-refused" role="alert">
            <strong>{answer.error.message}</strong>
            <p><code>{answer.error.code}</code> {HELP[answer.error.code] ?? 'Change the query and run it again.'}</p>
            {answer.error.hint && <p>Hint: {answer.error.hint}</p>}
          </div>
        ) : answer?.table ? (
          <Results table={answer.table} />
        ) : (
          <Skeleton rows={3} />
        )}
      </section>
    </div>
  );
}

const show = (v: unknown) => (v === null ? 'null' : typeof v === 'object' ? JSON.stringify(v) : String(v));

export function Results({ table, label = 'Answer' }: { table: Table; label?: string }) {
  const { columns, rows } = table;
  const numeric = columns.map((_, c) => rows.length > 0 && rows.every((r) => r[c] === null || typeof r[c] === 'number') && rows.some((r) => r[c] !== null));
  // One label and one number: draw the numbers too.
  const bars = columns.length === 2 && !numeric[0] && numeric[1];
  const max = bars ? Math.max(1e-9, ...rows.map((r) => Math.abs(Number(r[1])))) : 0;
  return (
    <div className="results table-scroll" tabIndex={0} role="region" aria-label={label}>
      <table className={`data${bars ? ' with-bars' : ''}`}>
        <caption className="sr">{label}</caption>
        <thead>
          <tr>
            {columns.map((name, c) => <th key={c} scope="col" className={numeric[c] ? 'n' : ''}>{name.replaceAll('_', ' ')}</th>)}
            {bars && <th aria-hidden="true" />}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i}>
              {row.map((v, c) => <td key={c} className={`${numeric[c] ? 'n' : ''}${v === null ? ' null' : ''}`}>{show(v)}</td>)}
              {bars && <td className="bar-cell" aria-hidden="true"><i style={{ width: `${(Math.abs(Number(row[1])) / max) * 100}%` }} /></td>}
            </tr>
          ))}
          {!rows.length && (
            <tr><td colSpan={columns.length || 1} className="null">No rows. The query ran and nothing matches it.</td></tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
