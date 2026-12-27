import { useState, type ReactNode } from 'react';
import type { Attention, DietitianToday, Visit } from '../../../contract.ts';
import { useAction, useSession, useWrite } from '../../data.ts';
import { dayTime, explain, fullDay, weekday } from '../../format.ts';
import { Button, Empty, Notice, Skeleton } from '../../kit/index.ts';
import { go, href } from '../../router.ts';
import { ThreadDrawer } from '../client/Thread.tsx';
import './today.css';

type Person = { id: number; name: string };
type Task = { key: string; name: string; why: ReactNode } & ({ visit: Visit } | { item: Attention });

const STEP: Record<Attention['kind'], { label: string; write?: boolean }> = {
  weight_up: { label: 'Look at the week' },
  ending: { label: 'Ask about renewing', write: true },
  gaps: { label: 'Fill the week' },
  no_visit: { label: 'Suggest a visit', write: true },
};

export default function Today() {
  const query = useAction('dietitianToday', {});
  if (!query.data) return query.error ? <Empty title="Today cannot be shown">{explain(query.error)}</Empty> : <Skeleton rows={5} />;
  return <View data={query.data} />;
}

function View({ data }: { data: DietitianToday }) {
  const session = useSession();
  const answer = useWrite('answerVisit');
  const [said, setSaid] = useState<{ tone: 'done' | 'refused'; title: string; body: string; client?: boolean } | null>(null);
  const [declining, setDeclining] = useState<number | null>(null);
  const [writing, setWriting] = useState<Person | null>(null);
  const lina = session.people.find((p) => p.name === 'Lina Farah')?.personId;

  async function reply(v: Visit, accept: boolean) {
    try {
      await answer.run({ visitId: v.visitId, accept });
      setDeclining(null);
      setSaid({
        tone: 'done',
        title: accept ? 'Visit accepted' : 'Visit declined',
        body: accept ? `${v.clientName}, ${dayTime(v.startsAt)}. It is now in the diary.` : `${v.clientName} will see it as declined, and the time is free again.`,
        client: v.clientId === lina,
      });
      document.getElementById('today-queue')?.focus();
    } catch (e) {
      setSaid({ tone: 'refused', title: explain(e), body: 'The request is unchanged.' });
    }
  }

  const past = (v: Visit) => v.startsAt.slice(0, 10) < data.today;
  const tasks: Task[] = [
    ...data.requests.map((v): Task => ({ key: `v${v.visitId}`, name: v.clientName, visit: v, why: <>{past(v) ? 'Asked' : 'Asks'} for a visit on <b>{dayTime(v.startsAt)}</b>{v.note ? <>: “{v.note}”</> : null}{past(v) ? '. That day has passed.' : ''}</> })),
    ...data.attention.map((a): Task => ({ key: `${a.kind}${a.clientId}`, name: a.clientName, item: a, why: a.detail.replace(/\b1 days\b/, '1 day') })),
  ];

  const actions = (t: Task, lead: boolean) => {
    const variant = lead ? 'press' : 'quiet';
    if ('visit' in t) {
      const v = t.visit;
      if (past(v))
        return (
          <Button small={!lead} variant={variant} onClick={() => reply(v, false)} disabled={answer.busy} aria-label={`Close the request from ${t.name}`}>Close request</Button>
        );
      return declining === v.visitId ? (
        <>
          <span className="sure">Decline it?</span>
          <Button small={!lead} onClick={() => reply(v, false)} disabled={answer.busy} autoFocus>Yes, decline</Button>
          <Button small={!lead} variant="plain" onClick={() => setDeclining(null)}>Keep it</Button>
        </>
      ) : (
        <>
          <Button small={!lead} variant={variant} onClick={() => reply(v, true)} disabled={answer.busy} aria-label={`Accept ${t.name}`}>Accept</Button>
          <Button small={!lead} variant="plain" onClick={() => setDeclining(v.visitId)} aria-label={`Decline ${t.name}`}>Decline</Button>
        </>
      );
    }
    const step = STEP[t.item.kind];
    return (
      <Button small={!lead} variant={variant} aria-label={`${step.label}: ${t.name}`} onClick={() => (step.write ? setWriting({ id: t.item.clientId, name: t.name }) : go('dietitian', 'clients', t.item.clientId))}>
        {step.label}
      </Button>
    );
  };

  const [first, ...rest] = tasks;

  return (
    <div className="today-screen">
      <section className="queue" id="today-queue" tabIndex={-1} aria-label="Waiting on you">
        <header>
          <h1>Today, {weekday(data.today)}</h1>
          <p>{tasks.length ? `${tasks.length} ${tasks.length === 1 ? 'thing is' : 'things are'} waiting on you, most urgent first.` : 'Nothing is waiting on you.'}</p>
        </header>
        {said && (
          <Notice tone={said.tone} title={said.title} actions={said.client ? <Button small onClick={() => go('client', 'dietitian')}>See it as Lina</Button> : undefined}>
            {said.body}
          </Notice>
        )}
        {first ? (
          <>
            <article className="lead" aria-labelledby="lead-name">
              <h2 id="lead-name"><a href={href('dietitian', 'clients', 'visit' in first ? first.visit.clientId : first.item.clientId)}>{first.name}</a></h2>
              <p>{first.why}</p>
              <div className="do">{actions(first, true)}</div>
            </article>
            <ul className="then">
              {rest.map((t) => (
                <li key={t.key}>
                  <a href={href('dietitian', 'clients', 'visit' in t ? t.visit.clientId : t.item.clientId)}>{t.name}</a>
                  <span>{t.why}</span>
                  <div className="do">{actions(t, false)}</div>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <Empty title="All caught up" action={<Button variant="press" onClick={() => go('dietitian', 'clients')}>Look through your clients</Button>}>No requests to answer and no client needs a look.</Empty>
        )}
      </section>

      <section className="diary" aria-labelledby="diary-h">
        <h2 id="diary-h">Visits today</h2>
        <p className="diary-day">{fullDay(data.today)}</p>
        {data.visits.length ? (
          <ol>
            {data.visits.map((v) => (
              <li key={v.visitId}>
                <time>{v.startsAt.slice(11, 16)}</time>
                <div>
                  <a href={href('dietitian', 'clients', v.clientId)}>{v.clientName}</a>
                  <span>{v.minutes} minutes{v.note ? `. ${v.note}` : ''}</span>
                </div>
              </li>
            ))}
          </ol>
        ) : (
          <p className="diary-none">No visits today. Requests you accept for today appear here.</p>
        )}
      </section>
      <ThreadDrawer person={writing} onClose={() => setWriting(null)} />
    </div>
  );
}
