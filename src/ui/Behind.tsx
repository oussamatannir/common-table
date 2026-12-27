import type { SqlStep } from '../contract.ts';
import { Drawer, SqlView } from './kit/index.ts';
import { useTrace, type Trace } from './trace.ts';

const show = (v: unknown) => (v === null ? 'null' : typeof v === 'object' ? JSON.stringify(v) : String(v));

export function BehindDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const trace = useTrace();
  // Changes first: they are what you just did.
  const ordered = [...trace.filter((t) => t.change), ...trace.filter((t) => !t.change)];
  return (
    <Drawer open={open} onClose={onClose} title="Behind this screen">
      {!ordered.length && <p className="behind-none">Nothing has run for this screen yet. Open a client's week or change something, then look again.</p>}
      {open && ordered.map((t) => <Run key={t.action} t={t} />)}
    </Drawer>
  );
}

/** The transaction's own lines (begin, identity, role, commit) read as one block, so the real statements stand out. */
const PLUMBING = /^(begin|commit|rollback|set |select set_config)/i;
function group(steps: SqlStep[]) {
  const out: (SqlStep & { plumbing: boolean })[] = [];
  for (const step of steps) {
    const plumbing = PLUMBING.test(step.sql);
    const previous = out[out.length - 1];
    const filled = step.params.reduce<string>((sql, p, i) => sql.replace(`$${i + 1}`, `'${show(p)}'`), step.sql);
    const sql = plumbing ? `${filled};` : step.sql.trimStart();
    if (plumbing && previous?.plumbing) previous.sql += `\n${sql}`;
    else out.push({ ...step, sql, plumbing });
  }
  return out;
}

function Run({ t }: { t: Trace }) {
  return (
    <section className="run">
      <h3>{t.change ? 'Change' : 'Read'}: {t.action.replace(/[A-Z]/g, (c) => ` ${c.toLowerCase()}`)}</h3>
      <p className="meta">
        {t.ranAs ? <>Ran as <code>{t.ranAs}</code> in {Math.round(t.ms)} ms</> : <>Refused, code <code>{t.error?.code}</code></>}
      </p>
      {t.error && <p className="refusal">{t.error.message}</p>}
      {group(t.sql).map((s, i) => (
        <div key={i} className="step">
          <SqlView sql={s.sql} label={`Statement ${i + 1}`} />
          {!s.plumbing && (
            <p className="meta">
              {s.params.length > 0 && <>{s.params.map((p, n) => <code key={n}>${n + 1} = {show(p)}</code>)} </>}
              {s.rows} {s.rows === 1 ? 'row' : 'rows'}, {s.ms < 1 ? 'under 1' : Math.round(s.ms)} ms
            </p>
          )}
        </div>
      ))}
    </section>
  );
}
