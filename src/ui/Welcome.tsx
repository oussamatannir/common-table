import { useSession } from './data.ts';
import { Button, Fork, Knife, Mark, Plate } from './kit/index.ts';
import { go, href } from './router.ts';
import { SEEN } from './Tips.tsx';
import './welcome.css';

const PLACES = [
  { seat: 'dietitian', home: 'today', name: 'Maya', title: 'dietitian', does: 'Plan what each client eats this week.', slug: 'quinoa-salad', size: 'big' },
  { seat: 'kitchen', home: 'service', name: 'Rami', title: 'kitchen', does: 'Cook today\u2019s meals and keep the store stocked.', slug: 'chickpea-curry', size: 'mid' },
  { seat: 'client', home: 'week', name: 'Lina', title: 'client', does: 'See your meals, log your weight, book a visit.', slug: 'lemon-chicken', size: 'big' },
] as const;

export function Welcome() {
  const { people } = useSession();
  /** Maya's first visit opens on Lina's week, where the next step is waiting. After that she starts at Today. */
  function sit(seat: (typeof PLACES)[number]['seat'], home: string) {
    const lina = people.find((p) => p.name === 'Lina Farah');
    if (seat === 'dietitian' && lina && !localStorage.getItem(SEEN.maya)) {
      localStorage.setItem(SEEN.maya, 'yes');
      return go('dietitian', 'clients', lina.personId);
    }
    go(seat, home);
  }

  return (
    <main className="welcome seats" tabIndex={-1}>
      <header>
        <p className="brand"><Mark /> Common Table</p>
        <h1>Three people, one table. Pick a seat.</h1>
        <p>A diet center where a change made in one seat shows up in the other two.</p>
      </header>
      <div className="tabletop">
        {PLACES.map((p, i) => (
          <section key={p.seat} className={`place place-${p.seat}`} aria-labelledby={`p-${p.seat}`}>
            <div className="setting" aria-hidden="true" onClick={() => sit(p.seat, p.home)}>
              <Fork />
              <span className="mat"><Plate slug={p.slug} name={p.name} /></span>
              <Knife />
            </div>
            <h2 id={`p-${p.seat}`}>{p.name}, {p.title}</h2>
            <p>{p.does}</p>
            <Button variant={i === 0 ? 'press' : 'quiet'} onClick={() => sit(p.seat, p.home)}>Sit as {p.name}</Button>
          </section>
        ))}
        <div className="dish">
          <p><strong>One database</strong> in the middle of the table, running in this tab.</p>
          <a href={href('database', 'break')}>Look inside it</a>
        </div>
      </div>
      <a className="credits" href="./credits.html">Credits</a>
    </main>
  );
}
