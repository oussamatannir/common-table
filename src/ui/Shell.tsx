import { useEffect, useRef, useState } from 'react';
import type { Actor } from '../contract.ts';
import { ActorContext, useSession, useWrite } from './data.ts';
import { BehindDrawer } from './Behind.tsx';
import { fullDay } from './format.ts';
import { Button, Dialog, Mark, More } from './kit/index.ts';
import { href, type Route, type Seat } from './router.ts';
import { SEATS } from './screens.ts';
import { SEEN, ThingsDialog, TryLine } from './Tips.tsx';
import './shell.css';

export function Shell({ route, onReset }: { route: Route; onReset: () => Promise<void> }) {
  const session = useSession();
  const seat = SEATS[route.seat!];
  const screen = seat.screens.find((s) => s.id === route.screen) ?? seat.screens[0]!;
  const person = session.people.find((p) => p.role === seat.role && p.name === seat.person) ?? session.people.find((p) => p.role === seat.role);
  const personId = person?.personId ?? 0;
  const [actor, setActor] = useState<Actor>({ role: seat.role, personId });
  if (actor.role !== seat.role || actor.personId !== personId) setActor({ role: seat.role, personId });

  const main = useRef<HTMLElement>(null);
  const first = useRef(true);
  const path = [route.seat, screen.id, route.params[0]].join('/');
  useEffect(() => {
    document.title = `${screen.label}, ${seat.label.toLowerCase()} | Common Table`;
    if (first.current) first.current = false;
    else {
      main.current?.focus({ preventScroll: true });
      main.current?.scrollTo(0, 0);
      scrollTo(0, 0);
    }
  }, [path]);

  // The line belongs to the first screen this browser ever opens, and leaves with it.
  const [line, setLine] = useState(() => (localStorage.getItem(SEEN.tips) ? null : path));
  const [things, setThings] = useState(false);
  useEffect(() => localStorage.setItem(SEEN.tips, 'shown'), []);
  if (line !== null && line !== path) setLine(null);

  const View = route.params.length && screen.detail ? screen.detail : screen.view;

  return (
    <ActorContext value={actor}>
      <div className="shell">
        <a className="skip" href="#main" onClick={(e) => { e.preventDefault(); main.current?.focus(); }}>Skip to the screen</a>
        <Header seatId={route.seat!} screenId={screen.id} onReset={onReset} onThings={() => setThings(true)} />
        {line === path && <TryLine onOpen={() => setThings(true)} onDismiss={() => { setLine(null); main.current?.focus({ preventScroll: true }); }} />}
        <main id="main" ref={main} tabIndex={-1} aria-label={screen.label}>
          <View key={`${route.seat}/${screen.id}/${route.params[0] ?? ''}`} />
        </main>
        <ThingsDialog open={things} onClose={() => setThings(false)} />
      </div>
    </ActorContext>
  );
}

function Header({ seatId, screenId, onReset, onThings }: { seatId: Seat; screenId: string; onReset: () => Promise<void>; onThings: () => void }) {
  const session = useSession();
  const nextDay = useWrite('nextDay');
  const [dialog, setDialog] = useState<'behind' | 'about' | 'reset' | null>(null);
  const [resetting, setResetting] = useState(false);
  const [failed, setFailed] = useState('');
  const close = () => setDialog(null);
  const menu = useRef<HTMLDivElement>(null);
  const more = useRef<HTMLButtonElement>(null);
  /** A menu item disappears with the menu, so the dialog is opened from the button: focus has somewhere to return to. */
  const pick = (open: () => void) => {
    menu.current?.hidePopover();
    more.current?.focus();
    open();
  };

  return (
    <header className="topbar">
      <a className="brand" href={href()}><Mark /> <span>Common Table</span></a>
      <nav className="seat-switch" aria-label="Seat">
        {(Object.keys(SEATS) as Seat[]).map((id) => (
          <a key={id} href={href(id, SEATS[id].screens[0]!.id)} className={id === 'database' ? 'apart' : ''} aria-current={id === seatId ? 'true' : undefined}>
            {SEATS[id].label}
          </a>
        ))}
      </nav>
      <nav className="tabs" aria-label={`${SEATS[seatId].label} screens`}>
        {SEATS[seatId].screens.map((s) => (
          <a key={s.id} href={href(seatId, s.id)} aria-current={s.id === screenId ? 'page' : undefined}>{s.label}</a>
        ))}
      </nav>
      <div className="day-tools">
        <span className="demo-day" title="The demo's own calendar">
          <span className="sr">Demo day: </span>
          {fullDay(session.today)}
        </span>
        <Button small disabled={nextDay.busy} onClick={() => nextDay.run({}).catch((e: { message: string }) => setFailed(e.message))}>Next day</Button>
      </div>
      <Button small className="behind-btn" onClick={() => setDialog('behind')} aria-haspopup="dialog">
        <span className="long">Behind this screen</span>
        <span className="short" aria-hidden="true">SQL</span>
      </Button>
      <button type="button" ref={more} className="icon-btn more" popoverTarget="more-menu" aria-label="More"><More /></button>
      <div id="more-menu" popover="auto" ref={menu} className="menu">
        <button type="button" onClick={() => pick(onThings)}>Three things to try</button>
        <button type="button" onClick={() => pick(() => setDialog('about'))}>About</button>
        <button type="button" onClick={() => pick(() => setDialog('reset'))}>Start over</button>
      </div>

      <BehindDrawer open={dialog === 'behind'} onClose={close} />
      <Dialog open={dialog === 'about'} onClose={close} title="About Common Table">
        <p>A diet center where the dietitian, the kitchen and the client work from one PostgreSQL database. It runs inside this browser tab, so there is no server and no account.</p>
        <p>The database itself refuses unsafe meals and counts stock. The people and meals are made up, and nothing here is health advice.</p>
        <p>Switching seats changes the database role you work as. It shows how the rules behave. It is not a security boundary, because the whole database is yours, in your browser.</p>
      </Dialog>
      <Dialog open={dialog === 'reset'} onClose={close} title="Start over?">
        <p>The demo goes back to how it began. Meals you planned, orders, weights and messages are erased from this browser.</p>
        <div className="dialog-actions">
          <Button
            variant="press"
            disabled={resetting}
            onClick={async () => {
              setResetting(true);
              try {
                await onReset();
              } catch (e) {
                setFailed((e as { message: string }).message);
              }
              setResetting(false);
              close();
            }}
          >
            {resetting ? 'Starting over' : 'Erase and start over'}
          </Button>
          <Button onClick={close}>Keep my changes</Button>
        </div>
      </Dialog>
      <Dialog open={!!failed} onClose={() => setFailed('')} title="That did not work">
        <p>{failed}</p>
      </Dialog>
    </header>
  );
}
