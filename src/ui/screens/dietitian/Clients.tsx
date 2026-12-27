import { useState } from 'react';
import type { ClientSummary } from '../../../contract.ts';
import { useAction } from '../../data.ts';
import { dayTime, explain, kg, list } from '../../format.ts';
import { Button, Empty, Segmented, Skeleton } from '../../kit/index.ts';
import { href } from '../../router.ts';
import './clients.css';

export default function Clients() {
  const query = useAction('clients', {});
  const [find, setFind] = useState('');
  const [order, setOrder] = useState<'name' | 'empty'>('name');
  if (!query.data) return query.error ? <Empty title="Clients cannot be shown">{explain(query.error)}</Empty> : <Skeleton rows={8} />;

  const term = find.trim().toLowerCase();
  const rows = query.data
    .filter((c) => !term || c.name.toLowerCase().includes(term) || c.allergies.some((a) => a.includes(term)))
    .sort((a, b) => (order === 'empty' ? a.filled / a.slots - b.filled / b.slots : 0) || a.name.localeCompare(b.name));

  return (
    <div className="clients-screen">
      <header>
        <h1>Clients</h1>
        <input type="search" aria-label="Search by name or allergy" placeholder="Search name or allergy" value={find} onChange={(e) => setFind(e.target.value)} />
        <Segmented label="Order" value={order} onChange={setOrder} options={[{ value: 'name', label: 'By name' }, { value: 'empty', label: 'Most to plan' }]} />
      </header>
      <p className="sr" role="status">{rows.length} of {query.data.length} clients shown</p>
      <div className="roster">
        {rows.length ? (
          <>
            <div className="roster-head" aria-hidden="true">
              <span>Client</span><span>Allergies</span><span>Meals planned this week</span><span>Weight since first log</span><span>Next visit</span>
            </div>
            <ul>{rows.map((c) => <Row key={c.clientId} c={c} />)}</ul>
          </>
        ) : query.data.length ? (
          <Empty title={`Nobody matches “${find.trim()}”`} action={<Button onClick={() => setFind('')}>Clear the search</Button>}>Try a first name or an allergy such as dairy.</Empty>
        ) : (
          <Empty title="No clients yet">Clients assigned to you appear here.</Empty>
        )}
      </div>
    </div>
  );
}

function Row({ c }: { c: ClientSummary }) {
  const change = c.changeKg;
  const known = change !== null && change !== undefined;
  // Full bar at 5 kg either way. Which direction is good depends on the person, so both look the same.
  const size = known ? Math.min(1, Math.abs(change) / 5) * 50 : 0;
  const words = !known ? 'Not logged' : Math.abs(change) < 0.05 ? 'No change' : `${change > 0 ? '+' : '−'}${kg(Math.abs(change))} kg`;
  return (
    <li>
      <a href={href('dietitian', 'clients', c.clientId)}>
        <span className="person"><b>{c.name}</b> <small>{c.age} years</small></span>
        <span className="allergies">
          {c.allergies.length ? <><i aria-hidden="true" /><span className="sr">Allergic to </span>{list(c.allergies)}</> : <span className="quiet">None</span>}
        </span>
        <span className="fill">
          <span className="track" aria-hidden="true"><i style={{ width: `${(c.filled / c.slots) * 100}%` }} /></span>
          <span><b>{c.filled}</b> of {c.slots}<span className="sr"> meals planned</span></span>
        </span>
        <span className="change">
          <span className="diverge" aria-hidden="true">{known && <i style={change < 0 ? { right: '50%', width: `${size}%` } : { left: '50%', width: `${size}%` }} />}</span>
          <span>{words}</span>
        </span>
        <span className="visit-at">{c.nextVisit ? <><span className="label">Visit </span>{dayTime(c.nextVisit)}</> : <span className="quiet">No visit booked</span>}</span>
      </a>
    </li>
  );
}
