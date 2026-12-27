import { useState, type FormEvent } from 'react';
import type { WeekView } from '../../../contract.ts';
import { useActor, useAction, useSession, useWrite } from '../../data.ts';
import { dayMonth, explain, fullDay, kg } from '../../format.ts';
import { Button, Empty, Notice, NumberField, Skeleton, WeightChart } from '../../kit/index.ts';
import { go } from '../../router.ts';
import './progress.css';

export default function Progress() {
  const me = useActor().personId;
  const { weekStart } = useSession();
  const query = useAction('week', { clientId: me, weekStart });
  if (!query.data) return query.error ? <Empty title="Your weight log cannot be shown">{explain(query.error)}</Empty> : <Skeleton rows={4} />;
  return <View key={query.data.today} view={query.data} />;
}

function View({ view }: { view: WeekView }) {
  const { weights, today, client } = view;
  const log = useWrite('logWeight');
  const latest = weights[weights.length - 1];
  const todays = latest?.day === today ? latest : undefined;
  const [value, setValue] = useState<number | ''>(latest?.kg ?? '');
  const [said, setSaid] = useState<{ tone: 'done' | 'refused' | 'info'; title: string; body: string; previous?: number } | null>(null);
  const [error, setError] = useState('');
  const dietitian = client.dietitianName.split(' ')[0]!;

  async function save(next: number, previous?: number) {
    try {
      await log.run({ kg: next });
      setSaid({ tone: 'done', title: `${kg(next)} kg saved for today`, body: `${dietitian} can see it. Saving again today replaces it.`, previous });
    } catch (e) {
      setSaid({ tone: 'refused', title: explain(e), body: 'Nothing was saved.' });
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    if (value === '' || value < 30 || value > 300) return setError('Enter a weight between 30 and 300 kg.');
    setError('');
    void save(Math.round(value * 10) / 10, todays?.kg);
  }

  return (
    <div className="progress-screen">
      <section className="entry">
        <h1>Progress</h1>
        <form onSubmit={submit} noValidate>
          <NumberField label="Weight today" unit="kg" step={0.1} min={30} max={300} value={value} onChange={(v) => (setValue(v), setError(''))} error={error} hint={todays ? `Saved today: ${kg(todays.kg)} kg.` : latest ? `Last entry: ${kg(latest.kg)} kg on ${dayMonth(latest.day)}.` : 'Your first entry.'} />
          <Button variant="press" type="submit" disabled={log.busy}>{todays ? 'Update today' : 'Save today'}</Button>
        </form>
        {said && (
          <Notice
            tone={said.tone}
            title={said.title}
            actions={said.tone === 'done' && (
              <>
                <Button small onClick={() => go('dietitian', 'clients', client.clientId)}>See it as {dietitian}</Button>
                {said.previous !== undefined && <Button variant="plain" small onClick={() => (setValue(said.previous!), void save(said.previous!))}>Undo</Button>}
              </>
            )}
          >
            {said.body}
          </Notice>
        )}
      </section>
      <section className="history" aria-labelledby="hist">
        <h2 id="hist">Your weight log</h2>
        {weights.length ? (
          <>
            <WeightChart points={weights.slice(-12)} height={220} />
            <ul tabIndex={0} aria-label="Entries, newest first">
              {[...weights].reverse().map((p) => (
                <li key={p.day}><span>{p.day === today ? 'Today' : fullDay(p.day)}</span><b>{kg(p.kg)} kg</b></li>
              ))}
            </ul>
          </>
        ) : (
          <p className="none">No entries yet. The chart starts with your first one.</p>
        )}
      </section>
    </div>
  );
}
