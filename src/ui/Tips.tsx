import { useSession } from './data.ts';
import { Close, Dialog } from './kit/index.ts';
import { href } from './router.ts';

/** What this browser has already been shown. "Start over" forgets both. */
export const SEEN = { maya: 'common-table.met-maya', tips: 'common-table.tips' };
export const forgetSeen = () => Object.values(SEEN).forEach((key) => localStorage.removeItem(key));

export function ThingsDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const lina = useSession().people.find((p) => p.name === 'Lina Farah');
  const week = lina ? href('dietitian', 'clients', lina.personId) : href('dietitian', 'clients');
  const to = (link: string, label: string) => <a href={link} onClick={onClose}>{label}</a>;
  return (
    <Dialog open={open} onClose={onClose} title="Three things to try">
      <ol className="things">
        <li>
          <p>Give Lina walnut pesto pasta and watch the database refuse.</p>
          {to(week, "Open Lina's week")}
        </li>
        <li>
          <p>Plan her Sunday dinner. Then cook today's lunch as the kitchen and watch stock drop.</p>
          {to(week, 'Plan Sunday dinner')}
          {to(href('kitchen', 'service'), 'Open the kitchen')}
        </li>
        <li>
          <p>Break a rule on purpose.</p>
          {to(href('database', 'break'), 'Try to break it')}
        </li>
      </ol>
    </Dialog>
  );
}

/** One quiet line on the first screen. It is part of the first paint, so nothing jumps and nothing is covered. */
export function TryLine({ onOpen, onDismiss }: { onOpen: () => void; onDismiss: () => void }) {
  return (
    <aside className="tryline" aria-label="Where to start">
      <span>New here?</span>
      <button type="button" className="tryline-open" aria-haspopup="dialog" onClick={onOpen}>Three things to try</button>
      <button type="button" className="icon-btn" aria-label="Dismiss" onClick={onDismiss}><Close /></button>
    </aside>
  );
}
