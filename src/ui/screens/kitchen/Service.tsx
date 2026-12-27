import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { Day, Slot, StockLine, Ticket } from '../../../contract.ts';
import { isDbError, useAction, useSession, useWrite } from '../../data.ts';
import { addDays, fullDay, list, num, SLOT_NAME, SLOTS } from '../../format.ts';
import { Button, Empty, Left, Notice, Plate, Right, Segmented, Skeleton } from '../../kit/index.ts';
import { go, href } from '../../router.ts';
import './service.css';

type Lane = 'planned' | 'cooking' | 'ready';
const LANES: { id: Lane; title: string; empty: string }[] = [
  { id: 'planned', title: 'To cook', empty: 'Every ticket for this meal has been started.' },
  { id: 'cooking', title: 'Cooking', empty: 'Nothing on the stove. Start a ticket from To cook.' },
  { id: 'ready', title: 'Ready', empty: 'Nothing waiting to be served.' },
];
/** The client seat of the demo. */
const CLIENT_SEAT = 'Lina Farah';
/** Wide but short windows get compact tickets. service.css uses the same query. */
const SHORT = '(min-width: 901px) and (max-height: 700px)';
function useShort() {
  return useSyncExternalStore(
    (changed) => {
      const query = matchMedia(SHORT);
      query.addEventListener('change', changed);
      return () => query.removeEventListener('change', changed);
    },
    () => matchMedia(SHORT).matches,
  );
}
const NEXT = {
  planned: { to: 'cooking', label: 'Start cooking' },
  cooking: { to: 'ready', label: 'Mark ready' },
  ready: { to: 'served', label: 'Mark served' },
} as const;

interface Taken { name: string; unit: string; quantity: number; before: number }
interface Last { lane: Lane; ticket: Ticket; taken: Taken[] }

export default function Service() {
  const session = useSession();
  const [day, setDay] = useState<Day>(session.today);
  // "Next day" in the header moves the screen with it.
  useEffect(() => setDay(session.today), [session.today]);
  const tickets = useAction('service', { day });
  const stock = useAction('stock', {});
  const isToday = day === session.today;

  const [picked, setPicked] = useState<Slot | null>(null);
  useEffect(() => setPicked(null), [day]);
  const fresh = tickets.data && !tickets.refreshing ? tickets.data : undefined;
  const open = (slot: Slot) => fresh?.filter((t) => t.slot === slot && t.status !== 'served' && t.status !== 'skipped').length ?? 0;
  const auto = SLOTS.find((s) => open(s) > 0) ?? 'breakfast';
  // Pin the meal time once it is known, so finishing it does not jump the screen away.
  useEffect(() => {
    if (picked === null && fresh) setPicked(auto);
  }, [picked, fresh, auto]);
  const slot = picked ?? auto;

  return (
    <div className="service">
      <header className="service-bar">
        <h1>Service</h1>
        <div className="day-nav" role="group" aria-label="Day of service">
          <button type="button" className="icon-btn" aria-label="Previous day" onClick={() => setDay(addDays(day, -1))}><Left /></button>
          <strong aria-live="polite">{isToday ? 'Today' : fullDay(day)}</strong>
          <button type="button" className="icon-btn" aria-label="Next day of tickets" onClick={() => setDay(addDays(day, 1))}><Right /></button>
          {!isToday && <Button small onClick={() => setDay(session.today)}>Back to today</Button>}
        </div>
        <Segmented
          label="Meal time"
          value={slot}
          onChange={setPicked}
          options={SLOTS.map((s) => ({
            value: s,
            label: (
              <>
                {SLOT_NAME[s]}
                {/* the badge keeps its place while the day loads, so the buttons do not move under the pointer */}
                <small>{!fresh ? '\u00a0' : open(s) ? <>{open(s)}<span className="sr"> to go</span></> : 'done'}</small>
              </>
            ),
          }))}
        />
        {fresh && (
          <p className="tally">
            <b>{fresh.filter((t) => t.status === 'served').length}</b> of {fresh.filter((t) => t.status !== 'skipped').length} plates served
          </p>
        )}
      </header>

      {!tickets.data ? (
        tickets.error ? (
          <Empty title="The tickets cannot be shown" action={<Button onClick={tickets.refetch}>Try again</Button>}>{tickets.error.message}</Empty>
        ) : (
          <Skeleton rows={5} />
        )
      ) : !tickets.data.length ? (
        <Empty title="No tickets on this day" action={<Button onClick={() => setDay(session.today)}>Back to today</Button>}>
          Tickets appear when the dietitian puts a meal on a plan.
        </Empty>
      ) : (
        <Pass key={`${day}|${slot}`} tickets={tickets.data.filter((t) => t.slot === slot)} stock={stock.data ?? []} live={isToday} past={day < session.today} />
      )}
    </div>
  );
}

function Pass({ tickets, stock, live, past }: { tickets: Ticket[]; stock: StockLine[]; live: boolean; past: boolean }) {
  const advance = useWrite('advanceTicket');
  const [last, setLast] = useState<Last | null>(null);
  const [refused, setRefused] = useState<{ entryId: number; message: string; hint?: string } | null>(null);
  const [done, setDone] = useState(false);
  const compact = useShort();
  const root = useRef<HTMLDivElement>(null);
  const follow = useRef<{ lane: Lane; index: number; entryId: number } | null>(null);

  const have = new Map(stock.map((s) => [s.name, s]));
  const byDish = (a: Ticket, b: Ticket) => Number(a.short.length > 0) - Number(b.short.length > 0) || a.mealName.localeCompare(b.mealName) || a.clientName.localeCompare(b.clientName);
  const lanes = { planned: [] as Ticket[], cooking: [] as Ticket[], ready: [] as Ticket[] };
  const finished: Ticket[] = [];
  for (const t of [...tickets].sort(byDish)) {
    if (t.status === 'served' || t.status === 'skipped') finished.push(t);
    else lanes[t.status].push(t);
  }
  const short = live ? lanes.planned.filter((t) => t.short.length) : [];
  // One yolk button: the next thing to do, left to right.
  const main = (lanes.planned.find((t) => !t.short.length) ?? lanes.cooking[0] ?? lanes.ready[0])?.entryId;

  // After a press the card moves on, so focus stays in the lane for the next one.
  useEffect(() => {
    const f = follow.current;
    if (!f || tickets.find((t) => t.entryId === f.entryId)?.status === f.lane) return;
    follow.current = null;
    const buttons = root.current?.querySelectorAll<HTMLElement>(`[data-lane="${f.lane}"] .advance`);
    const next = buttons?.[Math.min(f.index, buttons.length - 1)] ?? root.current?.querySelector<HTMLElement>(`[data-ticket="${f.entryId}"] .advance`) ?? root.current?.querySelector<HTMLElement>('.advance');
    next?.focus({ preventScroll: true });
    next?.closest('.ticket')?.scrollIntoView({ block: 'nearest' });
  }, [tickets]);

  async function move(t: Ticket, lane: Lane) {
    if (advance.busy) return;
    const to = NEXT[lane].to;
    const taken = lane === 'planned' ? t.recipe.map((r) => ({ ...r, before: have.get(r.name)?.stock ?? 0 })) : [];
    follow.current = { lane, index: lanes[lane].findIndex((x) => x.entryId === t.entryId), entryId: t.entryId };
    setRefused(null);
    try {
      await advance.run({ entryId: t.entryId, to });
      setLast({ lane: to === 'served' ? 'ready' : to, ticket: { ...t, status: to }, taken });
    } catch (e) {
      follow.current = null;
      setRefused({ entryId: t.entryId, message: isDbError(e) ? e.message : String(e), hint: isDbError(e) ? e.hint : undefined });
    }
  }

  const card = (t: Ticket) => (
    <TicketCard
      key={t.entryId}
      ticket={t}
      have={have}
      live={live}
      main={t.entryId === main}
      busy={advance.busy}
      arrived={last?.ticket.entryId === t.entryId}
      refused={refused?.entryId === t.entryId ? refused : null}
      onMove={move}
    />
  );

  if (!live)
    return (
      <div className="pass-other">
        <p className="other-note">{past ? 'This service is over.' : 'A look ahead.'} Only today's tickets can be cooked.</p>
        {tickets.length ? <ul className="ticket-grid">{[...tickets].sort(byDish).map(card)}</ul> : <p className="lane-empty">No tickets for this meal.</p>}
      </div>
    );

  const seeAs = last?.ticket.clientName === CLIENT_SEAT ? { label: `See it as ${CLIENT_SEAT.split(' ')[0]}`, act: () => go('client', 'week') } : { label: 'See it as the dietitian', act: () => go('dietitian', 'today') };

  const confirmation = last && (
    <Notice
      tone="done"
      title={last.taken.length ? 'Taken out of stock' : last.ticket.status === 'served' ? 'Served' : 'Ready to serve'}
      actions={<Button small onClick={seeAs.act}>{seeAs.label}</Button>}
    >
      {last.ticket.mealName} for {last.ticket.clientName}.
      {last.taken.length > 0 && (
        <span className="taken">
          {last.taken.map((i) => (
            <span key={i.name}>
              <b>{i.name}</b>
              <span>{num(i.before)} <span aria-hidden="true">→</span><span className="sr">to</span> {num(have.get(i.name)?.stock ?? i.before - i.quantity)} {i.unit}</span>
            </span>
          ))}
        </span>
      )}
    </Notice>
  );

  return (
    <div className="pass" ref={root}>
      <div className="lanes">
        {LANES.map((lane) => (
          <section key={lane.id} className="lane" data-lane={lane.id} aria-label={lane.title}>
            <header>
              <h2>{lane.title} <span className="count">{lanes[lane.id].length}</span></h2>
              {lane.id === 'planned' && short.length > 0 && (
                <button
                  type="button"
                  className="short-jump"
                  onClick={() => root.current?.querySelector<HTMLElement>(`[data-ticket="${short[0]!.entryId}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })}
                >
                  {short.length} short of stock
                </button>
              )}
            </header>
            <div className="lane-scroll">
              {!compact && last?.lane === lane.id && confirmation}
              {lanes[lane.id].length ? <ul>{lanes[lane.id].map(card)}</ul> : <p className="lane-empty">{lane.empty}</p>}
            </div>
          </section>
        ))}
      </div>
      {(finished.length > 0 || (compact && last)) && (
        <div className="pass-foot">
          {/* On short windows the confirmation sits under the lanes, so no ticket moves down. */}
          {compact && confirmation}
          {finished.length > 0 && (
            <div className={`finished${done ? ' open' : ''}`}>
              <button type="button" aria-expanded={done} onClick={() => setDone(!done)}>
                {done ? 'Hide' : 'Show'} finished ({finished.length})
              </button>
              <ul tabIndex={done ? 0 : -1}>
                {finished.map((t) => (
                  <li key={t.entryId}>
                    <b>{t.mealName}</b> {t.clientName}
                    <em>{t.status}</em>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function TicketCard({ ticket: t, have, live, main, busy, arrived, refused, onMove }: {
  ticket: Ticket; have: Map<string, StockLine>; live: boolean; main: boolean; busy: boolean; arrived: boolean;
  refused: { message: string; hint?: string } | null; onMove: (t: Ticket, lane: Lane) => void;
}) {
  const lane = t.status === 'served' || t.status === 'skipped' ? null : t.status;
  const short = live && t.short.length > 0;
  return (
    <li className={`ticket${short ? ' is-short' : ''}${arrived ? ' arrived' : ''}${lane ? '' : ' is-done'}`} data-ticket={t.entryId}>
      <div className="ticket-head">
        <Plate slug={t.slug} name={t.mealName} size={46} />
        <div>
          <h3>{t.mealName}</h3>
          <p className="who">{t.clientName}{!live && <em> {t.status}</em>}</p>
        </div>
      </div>
      {t.allergies.length > 0 && (
        <p className="warn"><i aria-hidden="true" />Allergic to {list(t.allergies)}</p>
      )}
      {t.note && <p className="note"><span className="sr">Client's note: </span>{t.note}</p>}
      <ul className="amounts" aria-label="Weigh out">
        {t.recipe.map((r) => (
          <li key={r.name} className={live && t.short.includes(r.name) ? 'out' : ''}>
            <b>{num(r.quantity)} {r.unit}</b>
            <span>{r.name}</span>
          </li>
        ))}
      </ul>
      {short && (
        <div className="shortage">
          {t.short.map((name) => {
            const need = t.recipe.find((r) => r.name === name);
            return (
              <p key={name}>
                <b>Short of {name.toLowerCase()}.</b> Needs {num(need?.quantity ?? 0)} {need?.unit}, {num(have.get(name)?.stock ?? 0)} {need?.unit} in store.
              </p>
            );
          })}
          <a href={href('kitchen', 'stock')}>Go to stock</a>
        </div>
      )}
      {refused && <Notice tone="refused" title={refused.message}>{refused.hint}</Notice>}
      {live && lane && (
        <Button
          className="advance"
          variant={main ? 'press' : 'quiet'}
          aria-disabled={busy}
          aria-label={`${NEXT[lane].label}: ${t.mealName} for ${t.clientName}`}
          onClick={() => onMove(t, lane)}
        >
          {NEXT[lane].label}
        </Button>
      )}
    </li>
  );
}
