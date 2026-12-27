import { useEffect, useRef, useState } from 'react';
import type { Day, Visit, WeekView } from '../../../contract.ts';
import { useActor, useAction, useSession, useWrite } from '../../data.ts';
import { addDays, dayTime, explain, fullDay, shortDay, weekday } from '../../format.ts';
import { Button, Empty, Field, Notice, Skeleton } from '../../kit/index.ts';
import { go } from '../../router.ts';
import { Thread } from './Thread.tsx';
import './maya.css';

export default function Dietitian() {
  const me = useActor().personId;
  const { weekStart } = useSession();
  const query = useAction('week', { clientId: me, weekStart });
  if (!query.data) return query.error ? <Empty title="This screen cannot be shown">{explain(query.error)}</Empty> : <Skeleton rows={4} />;
  return <View key={query.data.today} view={query.data} />;
}

const STATE: Record<Visit['status'], string> = { requested: 'Waiting for an answer', accepted: 'Confirmed', declined: 'Declined' };
const isWeekend = (d: Day) => ['Saturday', 'Sunday'].includes(weekday(d));

function View({ view }: { view: WeekView }) {
  const { client, today } = view;
  const name = client.dietitianName;
  const first = name.split(' ')[0]!;
  const days = Array.from({ length: 16 }, (_, i) => addDays(today, i + 1)).filter((d) => !isWeekend(d)).slice(0, 10);
  const [day, setDay] = useState<Day>(days[0]!);
  const [time, setTime] = useState('');
  const [note, setNote] = useState('');
  const [said, setSaid] = useState<{ tone: 'done' | 'refused'; title: string; body: string } | null>(null);
  const answer = useRef<HTMLDivElement>(null);
  const free = useAction('freeTimes', { day });
  const visits = useAction('myVisits', {});
  // the new row in the list above pushes the answer down, so look again when it arrives
  useEffect(() => {
    if (said) answer.current?.scrollIntoView({ block: 'nearest' });
  }, [said, visits.data]);
  const ask = useWrite('requestVisit');

  const upcoming = (visits.data ?? []).filter((v) => v.startsAt.slice(0, 10) >= today);
  const past = (visits.data ?? []).filter((v) => v.startsAt.slice(0, 10) < today).length;

  async function request() {
    try {
      const { data } = await ask.run({ startsAt: `${day}T${time}`, note: note.trim() || null });
      setSaid({ tone: 'done', title: `Asked for ${dayTime(data.startsAt)}`, body: `${first} will accept or decline it.` });
      setTime('');
      setNote('');
    } catch (e) {
      setSaid({ tone: 'refused', title: explain(e), body: 'No visit was requested.' });
    }
  }

  return (
    <div className="maya-screen">
      <div className="maya-visits">
        <header>
          <h1>{name}</h1>
          <p>Your dietitian. Book a half hour or send a message.</p>
        </header>
        <section aria-labelledby="mine-h">
          <h2 id="mine-h">Your visits</h2>
          {visits.data ? (
            upcoming.length ? (
              <ul className="visits">
                {upcoming.map((v) => (
                  <li key={v.visitId}><b>{dayTime(v.startsAt)}</b><span className={`visit-state ${v.status}`}>{STATE[v.status]}</span></li>
                ))}
              </ul>
            ) : (
              <p className="quiet">Nothing coming up{past ? ` (${past} past)` : ''}.</p>
            )
          ) : visits.error ? <p>{explain(visits.error)}</p> : <Skeleton rows={2} />}
        </section>
        <section aria-labelledby="book-h" className="book">
          <h2 id="book-h">Book a visit</h2>
          <div className="day-chips" role="group" aria-label="Day">
            {days.map((d) => (
              <button key={d} type="button" aria-pressed={d === day} onClick={() => (setDay(d), setTime(''), setSaid(null))}>{shortDay(d)}</button>
            ))}
          </div>
          {free.data && !free.refreshing ? (
            free.data.length ? (
              <div className="times-grid" role="group" aria-label={`Free times on ${fullDay(day)}`}>
                {free.data.map((t) => <button key={t} type="button" aria-pressed={t === time} onClick={() => (setTime(t), setSaid(null))}>{t}</button>)}
              </div>
            ) : (
              <p className="quiet">No free times on {fullDay(day)}. Try another day.</p>
            )
          ) : free.error ? <p>{explain(free.error)}</p> : <Skeleton rows={2} />}
          <Field label="What would you like to talk about? (optional)" value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} />
          <div className="ask" ref={answer}>
            <Button variant="press" disabled={!time || ask.busy} onClick={request}>{time ? `Ask for ${shortDay(day)}, ${time}` : 'Pick a time first'}</Button>
            {said && (
              <Notice tone={said.tone} title={said.title} actions={said.tone === 'done' ? <Button small onClick={() => go('dietitian', 'today')}>See it as {first}</Button> : undefined}>
                {said.body}
              </Notice>
            )}
          </div>
        </section>
      </div>
      <section className="maya-thread" aria-labelledby="talk-h">
        <h2 id="talk-h">Messages</h2>
        <Thread withPerson={client.dietitianId} name={name} />
      </section>
    </div>
  );
}
