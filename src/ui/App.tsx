import { useCallback, useEffect, useState } from 'react';
import type { Boot } from '../contract.ts';
import { BootScreen } from './Boot.tsx';
import { loadDb, SessionContext, useAction } from './data.ts';
import { go, useRoute, type Seat } from './router.ts';
import { SEATS } from './screens.ts';
import { Shell } from './Shell.tsx';
import { forgetSeen } from './Tips.tsx';
import { Welcome } from './Welcome.tsx';

const SEAT_KEY = 'common-table.seat';
const remembered = () => {
  const seat = localStorage.getItem(SEAT_KEY) as Seat | null;
  return seat && Object.hasOwn(SEATS, seat) ? seat : null;
};

export function App() {
  const [boot, setBoot] = useState<Boot>({ step: 'download', firstVisit: false });
  const [ready, setReady] = useState(false);

  const start = useCallback(async (takeOver = false) => {
    try {
      const db = await loadDb();
      if (takeOver) {
        setReady(false);
        await db.takeOver();
      }
      let last: Boot['step'] = 'download';
      await db.boot((b) => {
        last = b.step;
        setBoot(b);
      });
      const end = last as Boot['step'];
      if (end !== 'blocked' && end !== 'failed') setReady(true);
    } catch (e) {
      setBoot({ step: 'failed', message: e instanceof Error ? e.message : String((e as { message?: string }).message ?? e) });
    }
  }, []);

  useEffect(() => {
    void start();
  }, [start]);

  if (!ready || boot.step === 'blocked' || boot.step === 'failed') return <BootScreen boot={boot} onTakeOver={() => void start(true)} />;
  return <Ready />;
}

function Ready() {
  const session = useAction('session', {}, { silent: true });
  const route = useRoute();

  // Coming back with no address goes to the seat you sat in last.
  useEffect(() => {
    const seat = remembered();
    if (!location.hash && seat) location.replace(`#/${seat}/${SEATS[seat].screens[0]!.id}`);
  }, []);
  useEffect(() => {
    if (route.seat) localStorage.setItem(SEAT_KEY, route.seat);
    else document.title = 'Common Table';
  }, [route.seat]);

  if (session.error && !session.data) return <BootScreen boot={{ step: 'failed', message: session.error.message }} onTakeOver={() => {}} />;
  if (!session.data) return <BootScreen boot={{ step: 'people', firstVisit: false }} onTakeOver={() => {}} />;
  return (
    <SessionContext value={session.data}>
      {route.seat ? (
        <Shell
          route={route}
          onReset={async () => {
            await (await loadDb()).reset();
            localStorage.removeItem(SEAT_KEY);
            forgetSeen();
            go();
          }}
        />
      ) : (
        <Welcome />
      )}
    </SessionContext>
  );
}
