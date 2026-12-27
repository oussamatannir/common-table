import type { Boot } from '../contract.ts';
import { Button, Mark, Plate } from './kit/index.ts';
import './welcome.css';

const STEPS = [
  { step: 'download', label: 'Fetching PostgreSQL', slug: 'yogurt-berries' },
  { step: 'start', label: 'Starting the database', slug: 'lemon-chicken' },
  { step: 'schema', label: 'Creating tables and rules', slug: 'quinoa-salad' },
  { step: 'people', label: 'Seating the people', slug: 'herb-salmon' },
] as const;

export function BootScreen({ boot, onTakeOver }: { boot: Boot; onTakeOver: () => void }) {
  if (boot.step === 'blocked' || boot.step === 'failed') {
    const blocked = boot.step === 'blocked';
    return (
      <main className="welcome halted">
        <p className="brand"><Mark /> Common Table</p>
        <Plate size={150} state="refused" />
        <h1>{blocked ? 'Common Table is open in another tab' : 'The database did not start'}</h1>
        <p>
          {blocked
            ? 'Only one tab can hold the database at a time. You can move it here, and the other tab will stop.'
            : 'Reload to try again. A private window or a full disk can stop the browser from saving the data.'}
        </p>
        {boot.step === 'failed' && <p className="reason">{boot.message}</p>}
        <Button variant="press" onClick={blocked ? onTakeOver : () => location.reload()}>{blocked ? 'Use it here' : 'Reload'}</Button>
      </main>
    );
  }
  const percent = boot.step === 'download' ? boot.percent : undefined;
  const at = boot.step === 'ready' ? STEPS.length : STEPS.findIndex((s) => s.step === boot.step);
  return (
    <main className="welcome booting">
      <p className="brand"><Mark /> Common Table</p>
      <h1>{boot.firstVisit ? 'Laying the table' : 'Opening your table'}</h1>
      <ol className="laying">
        {STEPS.map((s, i) => (
          <li key={s.step} className={i < at ? 'done' : i === at ? 'now' : 'next'} aria-current={i === at ? 'step' : undefined}>
            <span className="spot">{i <= at && <Plate slug={s.slug} state={i === at ? 'loading' : 'idle'} size={84} />}</span>
            <span>{s.label}{i === at && percent !== undefined && <strong> {percent}%</strong>}</span>
          </li>
        ))}
      </ol>
      <p className="sr" role="status">{STEPS[at]?.label ?? 'Ready'}</p>
      {boot.firstVisit && <p className="note">A real database is being set up inside this browser tab. It happens once and takes about 6 MB.</p>}
    </main>
  );
}
