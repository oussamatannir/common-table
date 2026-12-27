import { useLayoutEffect, useRef, useState, type CSSProperties, type MouseEvent } from 'react';
import type { Day, PlanEntry, Slot, WeekView } from '../../../contract.ts';
import { isDbError, useAction, useSession, useWrite } from '../../data.ts';
import { addDays, dayMonth, dayTime, kg, list, num, sentence, shortDay, SLOT_NAME, SLOTS, weekday } from '../../format.ts';
import { Button, Empty, Left, Notice, Plate, plateScale, Right, Skeleton, Sparkline } from '../../kit/index.ts';
import { go, href, useRoute } from '../../router.ts';
import { useCountUp } from '../../useCountUp.ts';
import { ThreadDrawer } from '../client/Thread.tsx';
import './week.css';

interface Spot { day: Day; slot: Slot }
type Meal = WeekView['meals'][number];
interface Said { tone: 'done' | 'refused' | 'info'; title: string; body: string; undo?: () => Promise<void>; kitchen?: boolean }

const key = (s: Spot) => `${s.day}|${s.slot}`;
const slotName = (s: Spot) => `${weekday(s.day)} ${s.slot}`;
const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export default function Week() {
  const [id, at] = useRoute().params;
  const session = useSession();
  const clientId = Number(id);
  const weekStart = at ?? session.weekStart;
  const query = useAction('week', { clientId, weekStart });

  if (!query.data) {
    if (query.error)
      return <Empty title="This week cannot be shown" action={<a href={href('dietitian', 'clients')}>All clients</a>}>{query.error.message}</Empty>;
    return <Skeleton rows={6} />;
  }
  return <Board key={query.data.weekStart} view={query.data} refreshing={query.refreshing} />;
}

function Board({ view, refreshing }: { view: WeekView; refreshing: boolean }) {
  const { client, today, weekStart } = view;
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  const entries = new Map(view.entries.map((e) => [key(e), e]));
  const editable = (s: Spot) => s.day >= today && (entries.get(key(s))?.status ?? 'planned') === 'planned';
  const spots = days.flatMap((day) => SLOTS.map((slot) => ({ day, slot })));
  const firstGap = (list: Spot[]) => list.find((s) => editable(s) && !entries.has(key(s)));
  const gaps = spots.filter((s) => editable(s) && !entries.has(key(s))).length;

  const place = useWrite('placeMeal');
  const remove = useWrite('removeEntry');
  const fill = useWrite('fillGaps');

  const [picked, setPicked] = useState<Spot | null>(() => firstGap(spots) ?? spots.find(editable) ?? null);
  const selected = picked && editable(picked) ? picked : null;
  const [shownDay, setShownDay] = useState<Day>(() => picked?.day ?? (days.includes(today) ? today : weekStart));
  const [said, setSaid] = useState<Said | null>(null);
  const [refused, setRefused] = useState<{ spot: string; meal: Meal } | null>(null);
  const [arrived, setArrived] = useState<string[]>([]);
  const [writing, setWriting] = useState(false);
  const flight = useRef<{ spot: string; mealId: number; from: DOMRect } | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const tray = useRef<HTMLDivElement>(null);
  const timer = useRef(0);

  const current = selected ? entries.get(key(selected)) : undefined;
  const offered = selected
    ? view.meals.filter((m) => m.slots.includes(selected.slot)).sort((a, b) => a.blockedBy.length - b.blockedBy.length || a.kcal - b.kcal)
    : [];
  const dayKcal = (day: Day) => view.entries.filter((e) => e.day === day && e.status !== 'skipped').reduce((t, e) => t + e.kcal, 0);
  // A row is as tall as its biggest plate, so breakfast does not leave a band of empty table.
  const rowMax = SLOTS.map((slot) => Math.max(0.76, ...view.entries.filter((e) => e.slot === slot).map((e) => plateScale(e.kcal))));

  const seatButton = (spot: string) => root.current?.querySelector<HTMLElement>(`[data-seat="${spot}"] button`);

  function select(spot: Spot) {
    setPicked(spot);
    setShownDay(spot.day);
    setSaid(null);
    setRefused(null);
    requestAnimationFrame(() => {
      tray.current?.querySelector<HTMLElement>('.meal')?.focus({ preventScroll: true });
      if (matchMedia('(max-width: 1000px)').matches) tray.current?.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'start' });
    });
  }

  // The chosen plate flies from the tray to its place.
  useLayoutEffect(() => {
    const f = flight.current;
    if (!f || view.entries.find((e) => key(e) === f.spot)?.mealId !== f.mealId) return;
    flight.current = null;
    const plate = root.current?.querySelector<HTMLElement>(`[data-seat="${f.spot}"] .plate`);
    const well = plate?.parentElement?.closest<HTMLElement>('.well');
    if (!plate || !well || reducedMotion()) return;
    if (matchMedia('(max-width: 1000px)').matches) well.scrollIntoView({ block: 'center' });
    const to = plate.getBoundingClientRect();
    const dx = f.from.left + f.from.width / 2 - to.left - to.width / 2;
    const dy = f.from.top + f.from.height / 2 - to.top - to.height / 2;
    well.classList.add('landing');
    const animation = plate.animate(
      [
        { transform: `translate(${dx}px,${dy}px) scale(${f.from.width / to.width}) rotate(-40deg)` },
        { transform: `translate(${dx * 0.4}px,${dy * 0.4 - 36}px) scale(1.22) rotate(-12deg)`, offset: 0.45 },
        { transform: 'none' },
      ],
      { duration: 620, easing: 'cubic-bezier(.3,.7,.2,1)' },
    );
    animation.onfinish = () => {
      well.classList.remove('landing');
      setArrived([f.spot]);
    };
  }, [view]);

  function failed(e: unknown, spot: Spot, meal?: Meal) {
    flight.current = null;
    const message = sentence(isDbError(e) ? e.message : String(e));
    const staying = entries.get(key(spot));
    setSaid({ tone: 'refused', title: message, body: staying ? `Not placed. ${staying.mealName} stays.` : 'Not placed. The plate is still empty.' });
    if (meal) {
      clearTimeout(timer.current);
      setRefused({ spot: key(spot), meal });
      timer.current = window.setTimeout(() => setRefused(null), 2600);
    }
  }

  async function choose(meal: Meal, button: HTMLElement) {
    if (!selected || place.busy) return;
    const spot = selected;
    const before = entries.get(key(spot));
    if (before?.mealId === meal.mealId) return;
    setRefused(null);
    setArrived([]);
    flight.current = { spot: key(spot), mealId: meal.mealId, from: button.querySelector('.plate')!.getBoundingClientRect() };
    try {
      const { data } = await place.run({ clientId: client.clientId, ...spot, mealId: meal.mealId });
      const total = dayKcal(spot.day) - (before?.kcal ?? 0) + meal.kcal;
      setSaid({
        tone: 'done',
        title: 'The kitchen has it',
        body: `${slotName(spot)}: ${meal.name}. The day is now ${num(total)} kcal.`,
        kitchen: true,
        undo: async () => {
          if (before) await place.run({ clientId: client.clientId, ...spot, mealId: before.mealId });
          else await remove.run({ entryId: data.entryId });
        },
      });
    } catch (e) {
      failed(e, spot, meal);
    }
  }

  async function takeOff(entry: PlanEntry) {
    const spot = { day: entry.day, slot: entry.slot };
    try {
      await remove.run({ entryId: entry.entryId });
      setSaid({
        tone: 'done',
        title: 'Removed from the plate',
        body: `${slotName(spot)} is empty. ${entry.mealName} is back with the kitchen.`,
        undo: async () => void (await place.run({ clientId: client.clientId, ...spot, mealId: entry.mealId })),
      });
      seatButton(key(spot))?.focus();
    } catch (e) {
      failed(e, spot);
    }
  }

  async function fillGaps() {
    try {
      const { data } = await fill.run({ clientId: client.clientId, weekStart });
      setArrived(data.map(key));
      setSaid(
        data.length
          ? {
              tone: 'done',
              title: `Added ${data.length} ${data.length === 1 ? 'meal' : 'meals'}`,
              body: 'Each one is safe for this client and was sent to the kitchen.',
              kitchen: true,
              undo: async () => {
                for (const e of data) await remove.run({ entryId: e.entryId });
              },
            }
          : { tone: 'info', title: 'Nothing added', body: 'No safe meal with portions left fits the empty plates.' },
      );
      // The button is now disabled, so keep focus on the table.
      if (selected) seatButton(key(selected))?.focus();
    } catch (e) {
      setSaid({ tone: 'refused', title: sentence(isDbError(e) ? e.message : String(e)), body: 'Nothing was added.' });
    }
  }

  async function undo(step: () => Promise<void>) {
    setArrived([]);
    try {
      await step();
      setSaid({ tone: 'info', title: 'Undone', body: 'The week is as it was.' });
      if (selected) seatButton(key(selected))?.focus();
    } catch (e) {
      setSaid({ tone: 'refused', title: sentence(isDbError(e) ? e.message : String(e)), body: 'Not undone.' });
    }
  }

  const notice: Said =
    said ??
    (!selected
      ? { tone: 'info', title: days[6]! < today ? 'This week is over' : 'Nothing left to change', body: 'Plates from past days, and meals being cooked, stay as they are.' }
      : current
        ? { tone: 'info', title: slotName(selected), body: `${current.mealName}. Pick another meal to replace it.` }
        : { tone: 'info', title: `Next: ${slotName(selected)}`, body: `Pick a meal. ${num(Math.max(0, client.targetKcal - dayKcal(selected.day)))} kcal left to reach ${num(client.targetKcal)}.` });

  const first = view.weights[0];
  const last = view.weights[view.weights.length - 1];

  return (
    <div className="week-screen" ref={root} aria-busy={refreshing}>
      <section className="client-strip" aria-label="Client">
        <a className="icon-btn" href={href('dietitian', 'clients')} aria-label="All clients" title="All clients"><Left /></a>
        <h1>{client.name} <small>{client.age} years</small></h1>
        <p className="allergy">
          {client.allergies.length ? (
            <>
              <i aria-hidden="true" />Allergic to {list(client.allergies)}
            </>
          ) : (
            'No allergies'
          )}
        </p>
        <dl className="fact target"><dt>Daily target</dt><dd>{num(client.targetKcal)} kcal</dd></dl>
        <div className="trend">
          <dl className="fact"><dt>Weight</dt><dd>{first && last ? `${kg(first.kg)} to ${kg(last.kg)} kg` : 'Not logged'}</dd></dl>
          <Sparkline points={view.weights} height={36} />
        </div>
        <dl className="fact visit"><dt>Next visit</dt><dd>{view.nextVisit ? dayTime(view.nextVisit.startsAt) : 'None booked'}</dd></dl>
        <Button small onClick={() => setWriting(true)}>Messages</Button>
      </section>
      <ThreadDrawer person={writing ? { id: client.clientId, name: client.name } : null} onClose={() => setWriting(false)} />

      <div className="week-body">
        <section className="board" aria-label={`Week of ${dayMonth(weekStart)}`} style={{ gridTemplateRows: `24px ${rowMax.map((m) => `minmax(0, ${0.5 + m / 2}fr)`).join(' ')} auto` }}>
          <div className="day-strip" role="group" aria-label="Day shown">
            {days.map((day) => (
              <button key={day} type="button" aria-pressed={day === shownDay} onClick={() => {
                setShownDay(day);
                const mine = spots.filter((s) => s.day === day);
                const next = firstGap(mine) ?? mine.find(editable);
                setPicked(next ?? null);
                setSaid(null);
              }}>
                <span>{shortDay(day).split(' ')[0]}</span>
                <b>{shortDay(day).split(' ')[1]}</b>
                <i className={spots.some((s) => s.day === day && !entries.has(key(s))) ? 'gap' : ''} aria-hidden="true" />
              </button>
            ))}
          </div>
          {SLOTS.map((slot, i) => (
            <span key={slot} className="slot-label" aria-hidden="true" style={{ gridRow: i + 2 }}>{SLOT_NAME[slot]}</span>
          ))}
          {days.map((day, d) => {
            const col = { gridColumn: d + 2 };
            const tone = `${day === today ? ' today' : ''}${day === shownDay ? '' : ' off'}`;
            return (
              <div key={day} className="day" role="group" aria-label={`${weekday(day)} ${dayMonth(day)}`}>
                <span className={`column${tone}${selected?.day === day ? ' active' : ''}`} style={col} />
                <h2 className={tone} style={col}>
                  {shortDay(day)}
                  {day === today && <span> today</span>}
                </h2>
                {SLOTS.map((slot, m) => {
                  const spot = { day, slot };
                  const k = key(spot);
                  const entry = entries.get(k);
                  const open = editable(spot);
                  const isSelected = selected !== null && key(selected) === k;
                  const no = refused?.spot === k ? refused : null;
                  const style = { ...col, gridRow: m + 2, '--max': rowMax[m] } as CSSProperties;
                  const label = `${slotName(spot)}: `;
                  const pick = (e: MouseEvent) => (e.stopPropagation(), select(spot));
                  return (
                    <div key={slot} className={`seat${tone}`} style={style} data-seat={k}>
                      <div className={`well${no ? ' shake' : ''}${arrived.includes(k) ? ' arrived' : ''}`}>
                        {no ? (
                          <button type="button" className="plate-btn" onClick={pick} aria-label={`${label}${no.meal.name} was refused`}>
                            <Plate slug={no.meal.slug} name={no.meal.name} state="refused" />
                          </button>
                        ) : entry ? (
                          open ? (
                            <button type="button" className="plate-btn" onClick={pick} aria-pressed={isSelected} aria-label={`${label}${entry.mealName}, ${entry.kcal} kcal. Change`}>
                              <Plate slug={entry.slug} name={entry.mealName} kcal={entry.kcal} showKcal state={isSelected ? 'chosen' : 'idle'} />
                            </button>
                          ) : (
                            <Plate slug={entry.slug} name={entry.mealName} kcal={entry.kcal} showKcal state={entry.status === 'served' || entry.status === 'skipped' ? 'served' : 'idle'} />
                          )
                        ) : open ? (
                          <button type="button" className={`vacant${isSelected ? ' selected' : ''}`} onClick={pick} aria-pressed={isSelected} aria-label={`${isSelected ? 'Choose' : 'Add'} ${slotName(spot).toLowerCase()}`}>
                            <span>{isSelected ? 'Choose' : 'Add'}</span>
                          </button>
                        ) : (
                          <span className="vacant past" />
                        )}
                        {!no && entry && entry.status !== 'planned' && (
                          <em className={`stage ${entry.status}`} aria-hidden="true">{entry.status}</em>
                        )}
                      </div>
                      <p title={entry?.mealName}>
                        {entry ? entry.mealName : <span className="none">{open ? `No ${slot}` : 'No meal'}</span>}
                        {entry && entry.status !== 'planned' && <span className="sr">, {entry.status}</span>}
                      </p>
                    </div>
                  );
                })}
                <DayTotal className={`total${tone}`} style={col} kcal={dayKcal(day)} target={client.targetKcal} hasGap={SLOTS.some((slot) => editable({ day, slot }) && !entries.has(key({ day, slot })))} />
              </div>
            );
          })}
        </section>

        <div className="tray" ref={tray} onKeyDown={(e) => e.key === 'Escape' && selected && seatButton(key(selected))?.focus()}>
          <div className="week-tools">
            <button type="button" className="icon-btn" aria-label="Previous week" onClick={() => go('dietitian', 'clients', client.clientId, addDays(weekStart, -7))}><Left /></button>
            <strong>{dayMonth(weekStart)} to {dayMonth(days[6]!)}</strong>
            <button type="button" className="icon-btn" aria-label="Next week" onClick={() => go('dietitian', 'clients', client.clientId, addDays(weekStart, 7))}><Right /></button>
            <Button small onClick={fillGaps} disabled={!gaps || fill.busy}>Fill the gaps</Button>
          </div>
          <Notice
            tone={notice.tone}
            title={notice.title}
            actions={
              (notice.undo || notice.kitchen) && (
                <>
                  {notice.kitchen && <Button small onClick={() => go('kitchen', 'service')}>See it as the kitchen</Button>}
                  {notice.undo && <Button variant="plain" small onClick={() => undo(notice.undo!)}>Undo</Button>}
                </>
              )
            }
          >
            {notice.body}
          </Notice>
          {selected && (
            <>
              <div className="tray-head">
                <h2>Meals for {selected.slot}</h2>
                {current && <Button variant="plain" small onClick={() => takeOff(current)} disabled={remove.busy}>Remove from plate</Button>}
              </div>
              <ul className="meals">
                {offered.map((meal) => {
                  const bad = meal.blockedBy.length > 0;
                  const on = current?.mealId === meal.mealId;
                  return (
                    <li key={meal.mealId}>
                      <button type="button" className={`meal${bad ? ' blocked' : ''}`} aria-pressed={on} onClick={(e) => choose(meal, e.currentTarget)}>
                        <span className="thumb"><Plate slug={meal.slug} name={meal.name} state={bad ? 'refused' : 'idle'} /></span>
                        <span className="text">
                          <span className="name">{meal.name}</span>
                          <span className="facts">
                            {bad ? `Has ${list(meal.blockedBy)}` : `${meal.kcal} kcal, ${on ? 'on the plate' : meal.portionsLeft > 0 ? `${meal.portionsLeft} left` : 'none left'}`}
                          </span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function DayTotal({ className, style, kcal, target, hasGap }: { className: string; style: CSSProperties; kcal: number; target: number; hasGap: boolean }) {
  const shown = useCountUp(kcal);
  const diff = target - kcal;
  const words = hasGap && diff > 0 ? `${num(diff)} to go` : Math.abs(diff) < 25 ? 'on target' : `${num(Math.abs(diff))} ${diff > 0 ? 'under' : 'over'}`;
  return (
    <p className={`${className}${hasGap ? ' open' : ''}`} style={style}>
      <span className="figure">
        <b>{num(shown)}</b><span className="sr"> kcal, </span> <small>{words}</small>
      </span>
      <span className="meter" aria-hidden="true"><i style={{ transform: `scaleX(${Math.min(1, kcal / target)})` }} /></span>
    </p>
  );
}
