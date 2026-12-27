import { useRef, useState } from 'react';
import type { Day, PlanEntry, Slot, TicketStatus, WeekView } from '../../../contract.ts';
import { useActor, useAction, useSession, useWrite } from '../../data.ts';
import { addDays, explain, list, num, shortDay, SLOT_NAME, SLOTS, weekday } from '../../format.ts';
import { Button, Dialog, Empty, Field, Notice, Plate, Skeleton } from '../../kit/index.ts';
import { go } from '../../router.ts';
import './myweek.css';

const STATUS: Record<TicketStatus, string> = { planned: 'Not started yet', cooking: 'Being cooked', ready: 'Ready for you', served: 'Served', skipped: 'Skipped' };
type Said = { tone: 'done' | 'refused' | 'info'; title: string; body: string; undo?: () => Promise<void>; kitchen?: boolean };

export default function MyWeek() {
  const me = useActor().personId;
  const { weekStart } = useSession();
  const query = useAction('week', { clientId: me, weekStart });
  if (!query.data) return query.error ? <Empty title="Your week cannot be shown">{explain(query.error)}</Empty> : <Skeleton rows={4} />;
  return <View key={`${query.data.today} ${query.data.weekStart}`} view={query.data} />;
}

function View({ view }: { view: WeekView }) {
  const { client, today, weekStart } = view;
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  const [day, setDay] = useState<Day>(days.includes(today) ? today : weekStart);
  const [said, setSaid] = useState<Said | null>(null);
  const [swapping, setSwapping] = useState<PlanEntry | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const [noting, setNoting] = useState<PlanEntry | null>(null);
  const [note, setNote] = useState('');
  const place = useWrite('placeMeal');
  const skip = useWrite('skipEntry');
  const saveNote = useWrite('setNote');
  const dietitian = client.dietitianName.split(' ')[0]!;

  const of = (d: Day, s: Slot) => view.entries.find((e) => e.day === d && e.slot === s);
  const kcal = view.entries.filter((e) => e.day === day && e.status !== 'skipped').reduce((t, e) => t + e.kcal, 0);
  const isToday = day === today;

  const refuse = (e: unknown, body: string) => setSaid({ tone: 'refused', title: explain(e), body });

  async function swap(entry: PlanEntry, mealId: number, name: string) {
    setSwapping(null);
    try {
      await place.run({ clientId: client.clientId, day: entry.day, slot: entry.slot, mealId });
      setSaid({
        tone: 'done', title: `Swapped to ${name}`, body: `The kitchen now has it for ${weekday(entry.day)} ${entry.slot}.${entry.note ? ' Your note was cleared.' : ''}`, kitchen: true,
        undo: async () => {
          await place.run({ clientId: client.clientId, day: entry.day, slot: entry.slot, mealId: entry.mealId });
          if (entry.note) await saveNote.run({ entryId: entry.entryId, note: entry.note });
        },
      });
    } catch (e) {
      refuse(e, `${entry.mealName} stays.`);
    }
  }

  /** The pressed button is replaced, so focus moves to the one that took its place. */
  const refocus = (entryId: number) => requestAnimationFrame(() => root.current?.querySelector<HTMLElement>(`[data-entry="${entryId}"] button`)?.focus());

  const unskip = async (entry: PlanEntry) => {
    await place.run({ clientId: client.clientId, day: entry.day, slot: entry.slot, mealId: entry.mealId });
    refocus(entry.entryId);
  };

  async function skipMeal(entry: PlanEntry) {
    try {
      await skip.run({ entryId: entry.entryId });
      setSaid({ tone: 'done', title: 'Skipped', body: `The kitchen will not cook ${entry.mealName}.`, kitchen: true, undo: () => unskip(entry) });
      refocus(entry.entryId);
    } catch (e) {
      refuse(e, 'The meal is unchanged.');
    }
  }

  async function takeBack(entry: PlanEntry) {
    try {
      await unskip(entry);
      setSaid({ tone: 'done', title: 'Back on your plan', body: `The kitchen has ${entry.mealName} again.`, kitchen: true });
    } catch (e) {
      refuse(e, 'The meal stays skipped.');
    }
  }

  async function keepNote(entry: PlanEntry) {
    try {
      await saveNote.run({ entryId: entry.entryId, note: note.trim() || null });
      setNoting(null);
      setSaid({
        tone: 'done', title: note.trim() ? 'Note sent to the kitchen' : 'Note removed', body: `${SLOT_NAME[entry.slot]}, ${entry.mealName}.`, kitchen: true,
        undo: async () => void (await saveNote.run({ entryId: entry.entryId, note: entry.note })),
      });
    } catch (e) {
      setNoting(null);
      refuse(e, 'The note was not saved.');
    }
  }

  async function undo(step: () => Promise<void>) {
    try {
      await step();
      setSaid({ tone: 'info', title: 'Undone', body: 'Your meal is as it was.' });
    } catch (e) {
      refuse(e, 'Not undone.');
    }
  }

  const choices = swapping ? view.meals.filter((m) => m.slots.includes(swapping.slot) && m.mealId !== swapping.mealId) : [];
  const safe = choices.filter((m) => !m.blockedBy.length && m.portionsLeft > 0).sort((a, b) => Math.abs(a.kcal - swapping!.kcal) - Math.abs(b.kcal - swapping!.kcal));
  const unsafe = choices.filter((m) => m.blockedBy.length).length;

  return (
    <div className="my-week" ref={root}>
      <header>
        <h1>{isToday ? `Today, ${weekday(day)}` : weekday(day)}</h1>
        {!isToday && <Button variant="plain" small onClick={() => (setDay(today), setSaid(null))}>Back to today</Button>}
        {view.entries.length > 0 && <p className="energy">
          <b>{num(kcal)}</b> of {num(client.targetKcal)} kcal
          <span className="meter" aria-hidden="true"><i style={{ transform: `scaleX(${Math.min(1, kcal / client.targetKcal)})` }} /></span>
        </p>}
      </header>

      {said && (
        <Notice
          tone={said.tone}
          title={said.title}
          actions={(said.undo || said.kitchen) && (
            <>
              {said.kitchen && <Button small onClick={() => go('kitchen', 'service')}>See it as the kitchen</Button>}
              {said.undo && <Button variant="plain" small onClick={() => undo(said.undo!)}>Undo</Button>}
            </>
          )}
        >
          {said.body}
        </Notice>
      )}

      {view.entries.length === 0 ? (
        <Empty title="Nothing planned yet" action={<Button variant="press" onClick={() => go('client', 'dietitian')}>Write to {dietitian}</Button>}>{dietitian} has not planned this week. Your meals appear here as soon as they are chosen.</Empty>
      ) : (
        <ul className="places">
          {SLOTS.map((slot) => {
            const e = of(day, slot);
            const canChange = !!e && e.status === 'planned' && e.day >= today;
            return (
              <li key={slot} className={e?.status ?? 'none'}>
                <span className="big-well">
                  {e ? <Plate slug={e.slug} name={e.mealName} state={e.status === 'served' || e.status === 'skipped' ? 'served' : 'idle'} /> : <Plate />}
                </span>
                <div className="about">
                  <p className="slot">{SLOT_NAME[slot]}{e && <span>{e.kcal} kcal</span>}</p>
                  <h2>{e ? e.mealName : 'Nothing planned'}</h2>
                  {e && <p className={`status is-${e.status}`}>{e.status === 'planned' && e.day < today ? 'Not cooked' : STATUS[e.status]}</p>}
                  {e && noting?.entryId !== e.entryId && e.note && <p className="my-note" title={e.note}>“{e.note}”</p>}
                  {e && noting?.entryId === e.entryId ? (
                    <form onSubmit={(ev) => (ev.preventDefault(), void keepNote(e))} onKeyDown={(ev) => ev.key === 'Escape' && setNoting(null)}>
                      <Field label="Note for the kitchen" value={note} maxLength={200} onChange={(ev) => setNote(ev.target.value)} autoFocus />
                      <div className="acts">
                        <Button small type="submit" disabled={saveNote.busy}>Save note</Button>
                        <Button small variant="plain" onClick={() => setNoting(null)}>Cancel</Button>
                      </div>
                    </form>
                  ) : e?.status === 'skipped' && e.day >= today ? (
                    <div className="acts" data-entry={e.entryId}>
                      <Button small onClick={() => takeBack(e)} disabled={place.busy} aria-label={`Undo skip ${slot}`}>Undo skip</Button>
                    </div>
                  ) : canChange ? (
                    <div className="acts" data-entry={e.entryId}>
                      <Button small onClick={() => setSwapping(e)} aria-label={`Swap ${slot}`}>Swap</Button>
                      <Button small variant="plain" onClick={() => (setNoting(e), setNote(e.note ?? ''))}>{e.note ? 'Edit note' : 'Add a note'}</Button>
                      <Button small variant="plain" onClick={() => skipMeal(e)} disabled={skip.busy} aria-label={`Skip ${slot}`}>Skip</Button>
                    </div>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <nav className="other-days" aria-label="Days this week">
        {days.map((d) => (
          <button key={d} type="button" aria-pressed={d === day} onClick={() => (setDay(d), setSaid(null), setNoting(null))} aria-label={`${weekday(d)}${d === today ? ', today' : ''}: ${SLOTS.map((s) => of(d, s)?.mealName ?? `no ${s}`).join(', ')}`}>
            <b>{shortDay(d).split(' ')[0]} <br />{shortDay(d).split(' ')[1]}</b>
            <span aria-hidden="true">
              {SLOTS.map((s) => {
                const e = of(d, s);
                return <span key={s} className="mini">{e ? <Plate slug={e.slug} name={e.mealName} size={28} state={e.status === 'skipped' ? 'served' : 'idle'} /> : <i />}</span>;
              })}
            </span>
          </button>
        ))}
      </nav>

      <Dialog open={!!swapping} onClose={() => setSwapping(null)} title={swapping ? `Swap ${swapping.slot}` : 'Swap'}>
        {swapping && (
          <>
            <p>Instead of {swapping.mealName}, {swapping.kcal} kcal.</p>
            <ul className="swaps">
              {safe.map((m) => (
                <li key={m.mealId}>
                  <button type="button" onClick={() => swap(swapping, m.mealId, m.name)} disabled={place.busy}>
                    <span className="thumb-well"><Plate slug={m.slug} name={m.name} size={48} /></span>
                    <span><b>{m.name}</b><small>{m.kcal} kcal</small></span>
                  </button>
                </li>
              ))}
            </ul>
            {!safe.length && <p>No other safe meal is in stock for {swapping.slot}. Ask {dietitian}.</p>}
            {unsafe > 0 && <p className="left-out">{unsafe} {unsafe === 1 ? 'meal is' : 'meals are'} left out because of your {list(client.allergies)} allergy.</p>}
          </>
        )}
      </Dialog>
    </div>
  );
}
