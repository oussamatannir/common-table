import { useEffect, useRef, useState } from 'react';
import type { BreakResult, BreakTest } from '../../../contract.ts';
import { isDbError, useAction, useWrite } from '../../data.ts';
import { Button, Empty, Plate, Skeleton, SqlView } from '../../kit/index.ts';
import { ruleLines } from './rule.ts';
import './database.css';

const TRIED = 'common-table.tried';
const readTried = (): Record<string, BreakResult & { ranAs: string }> => {
  try {
    return JSON.parse(sessionStorage.getItem(TRIED) ?? '{}');
  } catch {
    return {};
  }
};

const CODES: Record<string, string> = {
  CT001: 'allergy rule, written for this database',
  CT003: 'status rule, written for this database',
  '42501': 'permission denied',
  '23514': 'check constraint violated',
  '23P01': 'exclusion constraint violated',
  '23001': 'delete restricted by a foreign key',
};

export default function BreakIt() {
  const tests = useAction('breakTests', {});
  if (!tests.data) {
    if (tests.error) return <Empty title="The attempts cannot be prepared" action={<Button onClick={tests.refetch}>Try again</Button>}>{tests.error.message}</Empty>;
    return <Skeleton rows={6} />;
  }
  return <Bench tests={tests.data} />;
}

function Bench({ tests }: { tests: BreakTest[] }) {
  const attempt = useWrite('tryBreak');
  const [id, setId] = useState(tests[0]!.id);
  const [tried, setTried] = useState(readTried);
  const [error, setError] = useState('');
  const [runs, setRuns] = useState(0);
  const detail = useRef<HTMLElement>(null);
  const rule = useRef<HTMLPreElement>(null);
  const test = tests.find((t) => t.id === id) ?? tests[0]!;
  const result = tried[test.id];
  const count = tests.filter((t) => tried[t.id]).length;
  const nextUntried = tests.find((t) => t.id !== test.id && !tried[t.id]);

  // Bring the deciding line of the rule into view.
  useEffect(() => {
    const box = rule.current;
    const hit = box?.querySelector<HTMLElement>('.hit');
    if (box) box.scrollTop = result && hit ? Math.max(0, hit.offsetTop - box.clientHeight / 3) : 0;
  }, [test.id, result]);

  function pick(next: string) {
    setId(next);
    setError('');
    setRuns(0);
    if (matchMedia('(max-width: 900px)').matches) requestAnimationFrame(() => detail.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }));
  }

  async function run() {
    if (attempt.busy) return;
    setError('');
    try {
      const { data, ranAs } = await attempt.run({ id: test.id });
      const next = { ...tried, [test.id]: { ...data, ranAs } };
      setTried(next);
      sessionStorage.setItem(TRIED, JSON.stringify(next));
      setRuns((n) => n + 1);
      if (matchMedia('(max-width: 900px)').matches) requestAnimationFrame(() => detail.current?.querySelector('.answer')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }));
    } catch (e) {
      setError(isDbError(e) ? e.message : String(e));
    }
  }

  return (
    <div className="break-screen">
      <nav className="attempts" aria-label="Attempts">
        <h1>Try to break it</h1>
        <p className="score" role="status">{count} of {tests.length} tried</p>
        <ul>
          {tests.map((t) => (
            <li key={t.id}>
              <button type="button" aria-current={t.id === test.id ? 'true' : undefined} onClick={() => pick(t.id)}>
                <Plate size={24} state={tried[t.id]?.stopped ? 'refused' : 'idle'} />
                <span>{t.title}</span>
                {tried[t.id] && <span className="sr">, tried</span>}
              </button>
            </li>
          ))}
        </ul>
        <p className="fine">Every attempt is rolled back. The whole database lives in your browser, so these roles show how PostgreSQL separates people. They do not hide secrets from you.</p>
      </nav>

      <article className="bench" ref={detail} aria-label={test.title}>
        <header>
          <h2>{test.title}</h2>
          <p>{test.attempt}</p>
        </header>

        <section className={`statement${runs && result?.stopped ? ' knocked' : ''}`} key={`s${runs}`} aria-label="Statement">
          <h3>The statement</h3>
          <SqlView sql={test.sql} label="The statement that will be run" />
          <div className="run-row">
            <Button variant="press" className="run-btn" onClick={run} aria-disabled={attempt.busy} autoFocus={runs > 0}>
              {attempt.busy ? 'Running' : result ? 'Run it again' : 'Run it'}
            </Button>
            {result && nextUntried && <Button onClick={() => pick(nextUntried.id)}>Next attempt</Button>}
          </div>
          <div className="answer-slot" aria-live="polite">
            {error && <p className="field-error">The attempt could not be prepared: {error}</p>}
            {result ? <Answer key={`${test.id}-${runs}`} test={test} result={result} /> : <p className="waiting">PostgreSQL's answer appears here.</p>}
          </div>
        </section>

        <section className="rule" aria-label="The rule">
          <h3>{result?.stopped ? 'The rule that stopped it' : 'The rule in the way'} <small>read from the catalog</small></h3>
          <pre ref={rule} tabIndex={0} aria-label="Rule definition">
            <code>
              {ruleLines(test.id, test.rule).map((l, i) => (
                <span key={i} className={l.hit ? 'hit' : ''}>{l.text || ' '}</span>
              ))}
            </code>
          </pre>
        </section>
      </article>
    </div>
  );
}

function Answer({ test, result }: { test: BreakTest; result: BreakResult & { ranAs: string } }) {
  const silent = result.stopped && !result.code;
  return (
    <div className={`answer${result.stopped ? ' refused' : ''}`}>
      <div className="answer-head">
        <Plate size={52} state={result.stopped ? 'refused' : 'idle'} />
        <div>
          <strong>{result.stopped ? (silent ? 'Nothing came back' : 'Refused') : 'It went through'}</strong>
          <span>
            {result.code ? <><code>{result.code}</code> {CODES[result.code]}</> : silent ? <><code>0 rows</code> and no error</> : 'Not stopped'}
          </span>
        </div>
      </div>
      <p className="said">{silent ? 'SELECT returned 0 rows.' : result.message}</p>
      {result.hint && <p className="hint">Hint: {result.hint}</p>}
      {silent && <Hidden />}
      <p className="role">Ran as <code>{result.ranAs}</code>, then rolled back.</p>
      {test.expectCode && result.code !== test.expectCode && <p className="hint">Expected {test.expectCode}.</p>}
    </div>
  );
}

/** "0 rows" only means something if the rows are there, so count them as a role that may see them. */
function Hidden() {
  const count = useAction('ask', { sql: 'select count(*) from weight_log where client_id <> 5' }, { silent: true });
  const n = count.data ? Number(count.data.rows[0]?.[0]) : null;
  return (
    <p className="hint">
      This is not an error. Row level security adds the policy's condition to the query, so other people's rows are never there to be read.
      {n !== null && <> The same condition asked by the read-only question role finds <b>{n} rows</b>.</>}
    </p>
  );
}
