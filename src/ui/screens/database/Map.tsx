import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import type { SchemaMap as Schema, SchemaTable } from '../../../contract.ts';
import { useAction } from '../../data.ts';
import { num } from '../../format.ts';
import { Button, Empty, Segmented, Skeleton } from '../../kit/index.ts';
import { AREAS, COLS, place, ROWS } from './layout.ts';
import { Results } from './Questions.tsx';
import './database.css';
import './map.css';

const rowsLabel = (n: number) => `${num(n)} ${n === 1 ? 'row' : 'rows'}`;

function useNarrow(query: string) {
  const [narrow, setNarrow] = useState(() => matchMedia(query).matches);
  useEffect(() => {
    const media = matchMedia(query);
    const change = () => setNarrow(media.matches);
    media.addEventListener('change', change);
    return () => media.removeEventListener('change', change);
  }, [query]);
  return narrow;
}

export default function SchemaMap() {
  const map = useAction('schemaMap', {});
  if (!map.data) {
    if (map.error) return <Empty title="The map cannot be read" action={<Button onClick={map.refetch}>Try again</Button>}>{map.error.message}</Empty>;
    return <Skeleton rows={6} />;
  }
  return <Explorer schema={map.data} />;
}

function Explorer({ schema }: { schema: Schema }) {
  const [name, setName] = useState('plan_entry');
  const narrow = useNarrow('(max-width: 1099px)');
  const detail = useRef<HTMLElement>(null);
  const table = schema.tables.find((t) => t.name === name) ?? schema.tables[0]!;

  function pick(next: string) {
    setName(next);
    if (narrow) requestAnimationFrame(() => detail.current?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }));
  }

  return (
    <div className="map-screen">
      <section className="map-side" aria-labelledby="map-h">
        <header>
          <h1 id="map-h">Map</h1>
          <p>{schema.tables.length} tables and {schema.links.length} links, read from the live catalog. Choose a table.</p>
        </header>
        {narrow ? <TableList schema={schema} chosen={table.name} onPick={pick} /> : <Canvas schema={schema} chosen={table.name} onPick={pick} />}
      </section>
      <Detail key={table.name} ref={detail} table={table} schema={schema} onPick={pick} />
    </div>
  );
}

function Canvas({ schema, chosen, onPick }: { schema: Schema; chosen: string; onPick: (name: string) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 860, h: 460 });
  useEffect(() => {
    const observer = new ResizeObserver(([e]) => e && setSize({ w: e.contentRect.width, h: e.contentRect.height }));
    observer.observe(box.current!);
    return () => observer.disconnect();
  }, []);

  const spots = place(schema.tables.map((t) => t.name));
  const rows = Math.max(ROWS, ...[...spots.values()].map(([, r]) => r + 1));
  const pad = { left: 18, top: 18, right: 4, bottom: 4 };
  const cw = (size.w - pad.left - pad.right) / COLS;
  const rh = (size.h - pad.top - pad.bottom) / rows;
  const at = (name: string) => {
    const [c, r] = spots.get(name)!;
    return { x: pad.left + (c + 0.5) * cw, y: pad.top + (r + 0.5) * rh };
  };
  const near = new Set(schema.links.flatMap((l) => (l.from === chosen ? [l.to] : l.to === chosen ? [l.from] : [])));

  // two columns into the same table are one line
  const pairs = [...new Set(schema.links.filter((l) => spots.has(l.from) && spots.has(l.to)).map((l) => `${l.from}>${l.to}`))];
  const path = (from: string, to: string) => {
    const a = at(from);
    const b = at(to);
    // the longest link goes round the outside, along the top and down the left edge
    if (from === 'meal' && to === 'dietitian') return `M${a.x} ${a.y} V14 Q${a.x} 6 ${a.x - 8} 6 H14 Q6 6 6 14 V${b.y - 8} Q6 ${b.y} 14 ${b.y} H${b.x}`;
    return `M${a.x} ${a.y} L${b.x} ${b.y}`;
  };

  function arrows(e: KeyboardEvent<HTMLDivElement>) {
    const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    const from = (e.target as HTMLElement).dataset.table;
    if (!step || !from) return;
    e.preventDefault();
    const [c, r] = spots.get(from)!;
    let best: [string, number] | null = null;
    for (const [name, [x, y]] of spots) {
      const along = (x - c) * step[0]! + (y - r) * step[1]!;
      if (along <= 0) continue;
      const score = along + 3 * Math.abs((x - c) * step[1]! + (y - r) * step[0]!);
      if (!best || score < best[1]) best = [name, score];
    }
    if (best) box.current?.querySelector<HTMLElement>(`[data-table="${best[0]}"]`)?.focus();
  }

  return (
    <div className="canvas" ref={box} onKeyDown={arrows}>
      {AREAS.map((a) => (
        <div key={a.id} className="area" style={{ left: pad.left + a.col * cw + 3, top: pad.top + a.row * rh + 3, width: a.cols * cw - 6, height: a.rows * rh - 6 }}>
          <span>{a.label}</span>
        </div>
      ))}
      <svg width={size.w} height={size.h} aria-hidden="true">
        {pairs
          .map((p) => p.split('>') as [string, string])
          .sort((a, b) => Number(a.includes(chosen)) - Number(b.includes(chosen)))
          .map(([from, to]) => {
            const on = from === chosen || to === chosen;
            return <path key={`${from}>${to}`} d={path(from, to)} className={on ? 'on' : ''} />;
          })}
      </svg>
      {schema.tables.map((t) => {
        const p = at(t.name);
        return (
          <button
            key={t.name}
            type="button"
            data-table={t.name}
            className={`node${near.has(t.name) ? ' near' : ''}`}
            aria-pressed={t.name === chosen}
            style={{ left: p.x, top: p.y, width: Math.min(150, cw - 8) }}
            onClick={() => onPick(t.name)}
          >
            <b>{t.name}</b>
            <span>{rowsLabel(t.rows)}</span>
          </button>
        );
      })}
    </div>
  );
}

function TableList({ schema, chosen, onPick }: { schema: Schema; chosen: string; onPick: (name: string) => void }) {
  const spots = place(schema.tables.map((t) => t.name));
  const groups = [...AREAS, { id: 'other', label: 'Other', col: 0, row: ROWS, cols: COLS, rows: 99 }];
  return (
    <div className="table-list">
      {groups.map((g) => {
        const mine = schema.tables.filter((t) => {
          const [c, r] = spots.get(t.name)!;
          return c >= g.col && c < g.col + g.cols && r >= g.row && r < g.row + g.rows;
        });
        return (
          mine.length > 0 && (
            <section key={g.id}>
              <h2>{g.label}</h2>
              <ul>
                {mine.map((t) => (
                  <li key={t.name}>
                    <button type="button" className="node" aria-pressed={t.name === chosen} onClick={() => onPick(t.name)}>
                      <b>{t.name}</b>
                      <span>{rowsLabel(t.rows)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )
        );
      })}
    </div>
  );
}

type Tab = 'columns' | 'rules' | 'rows';

function Detail({ table, schema, onPick, ref }: { table: SchemaTable; schema: Schema; onPick: (name: string) => void; ref: React.Ref<HTMLElement> }) {
  const [tab, setTab] = useState<Tab>('columns');
  const out = [...new Set(schema.links.filter((l) => l.from === table.name).map((l) => l.to))];
  const into = [...new Set(schema.links.filter((l) => l.to === table.name).map((l) => l.from))];
  const chips = (title: string, names: string[]) =>
    names.length > 0 && (
      <p className="chips">
        <span>{title}</span>
        {names.map((n) => <button key={n} type="button" onClick={() => onPick(n)}>{n}</button>)}
      </p>
    );
  return (
    <article className="table-detail" ref={ref} aria-label={`Table ${table.name}`}>
      <h2>{table.name} <small>{rowsLabel(table.rows)}</small></h2>
      {table.comment && <p className="comment">{table.comment}</p>}
      {chips('Points to', out)}
      {chips('Used by', into)}
      <Segmented<Tab>
        label="What to show"
        value={tab}
        onChange={setTab}
        options={[
          { value: 'columns', label: `Columns (${table.columns.length})` },
          { value: 'rules', label: `Rules (${table.rules.length})` },
          { value: 'rows', label: 'Rows' },
        ]}
      />
      <div className="tab-body" tabIndex={0} role="region" aria-label={tab}>
        {tab === 'columns' && (
          <ul className="columns">
            {table.columns.map((c) => (
              <li key={c.name}>
                <b>{c.name}</b>
                {c.key && <em>{c.key === 'primary' ? 'primary key' : 'foreign key'}</em>}
                <span>{c.type}{c.nullable ? ', can be empty' : ''}</span>
              </li>
            ))}
          </ul>
        )}
        {tab === 'rules' &&
          (table.rules.length ? (
            <ul className="rules">
              {table.rules.map((r) => (
                <li key={`${r.kind}${r.name}`}>
                  <p><em>{r.kind}</em> <b>{r.name}</b></p>
                  <code>{r.definition}</code>
                </li>
              ))}
            </ul>
          ) : (
            <p className="none">No rules on this table.</p>
          ))}
        {tab === 'rows' && <Sample table={table} />}
      </div>
    </article>
  );
}

function Sample({ table }: { table: SchemaTable }) {
  // the reporting role may see that messages exist, never what they say
  const hidden = table.name === 'message' ? ['body'] : [];
  const columns = table.columns.filter((c) => !hidden.includes(c.name));
  const query = useAction('ask', { sql: `select ${columns.map((c) => `"${c.name}"`).join(', ')} from "${table.name}" limit 5` });
  if (query.error) return <p className="none">These rows cannot be read: {query.error.message}</p>;
  if (!query.data) return <Skeleton rows={3} />;
  return (
    <>
      <p className="none">The first {query.data.rows.length} of {rowsLabel(table.rows)}.{hidden.length > 0 && ' The message text is left out: the reporting role may not read it.'}</p>
      <Results table={query.data} label={`Rows of ${table.name}`} />
    </>
  );
}
