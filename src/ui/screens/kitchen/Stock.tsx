import { useState } from 'react';
import type { StockLine } from '../../../contract.ts';
import { isDbError, useAction, useWrite } from '../../data.ts';
import { num } from '../../format.ts';
import { Button, Empty, Notice, Skeleton } from '../../kit/index.ts';
import { go } from '../../router.ts';
import './stock.css';

const shortBy = (l: StockLine) => Math.max(0, l.reserved - l.stock);
const money = (n: number) => `$${n.toFixed(2)}`;
/** Whole grams, rounded so that a part gram still counts. */
const amount = (n: number) => num(Math.ceil(n - 0.001));

export default function Stock() {
  const stock = useAction('stock', {});
  const receive = useWrite('receiveDelivery');
  const [showRest, setShowRest] = useState(false);
  const [typed, setTyped] = useState<Record<number, string>>({});
  const [said, setSaid] = useState<{ tone: 'done' | 'refused'; title: string; body: string } | null>(null);
  const [filled, setFilled] = useState<number[]>([]);

  if (!stock.data) {
    if (stock.error) return <Empty title="Stock cannot be shown" action={<Button onClick={stock.refetch}>Try again</Button>}>{stock.error.message}</Empty>;
    return <Skeleton rows={6} />;
  }
  const lines = [...stock.data].sort((a, b) => Number(shortBy(b) > 0) - Number(shortBy(a) > 0) || Number(b.toBuy > 0) - Number(a.toBuy > 0) || a.name.localeCompare(b.name));
  const short = lines.filter((l) => shortBy(l) > 0);
  const buy = lines.filter((l) => l.toBuy > 0);
  const qty = (l: StockLine) => typed[l.ingredientId] ?? String(l.toBuy);
  const arriving = buy.map((l) => ({ ingredientId: l.ingredientId, quantity: Number(qty(l)) })).filter((l) => l.quantity > 0);
  const cost = buy.reduce((t, l) => t + (Math.max(0, Number(qty(l)) || 0) / 100) * l.pricePer100, 0);

  async function take() {
    setSaid(null);
    try {
      await receive.run({ lines: arriving });
      setFilled(arriving.map((a) => a.ingredientId));
      setTyped({});
      setShowRest(true);
      setSaid({ tone: 'done', title: 'Delivery received', body: `${arriving.length} ${arriving.length === 1 ? 'ingredient' : 'ingredients'} added to stock. Waiting tickets can start now.` });
    } catch (e) {
      setSaid({ tone: 'refused', title: isDbError(e) ? e.message : String(e), body: 'Nothing was added. Check the amounts and try again.' });
    }
  }

  // One list: what just arrived, then what will run out, then everything else (already sorted: running low first).
  const arrived = lines.filter((l) => filled.includes(l.ingredientId));
  const out = short.filter((l) => !filled.includes(l.ingredientId));
  const rest = lines.filter((l) => !shortBy(l) && !filled.includes(l.ingredientId));
  const groups = [
    { id: 'arrived', title: 'Just delivered', lines: arrived },
    { id: 'short', title: `Will run out this week (${out.length})`, lines: out },
    { id: 'rest', title: `${out.length || arrived.length ? 'The rest' : 'All ingredients'} (${rest.length})`, lines: rest },
  ].filter((g) => g.lines.length);

  return (
    <div className="stock-screen">
      <section className="levels" aria-labelledby="stock-h">
        <header>
          <h1 id="stock-h">Stock</h1>
          <p className="legend" aria-hidden="true">
            <span><i className="k-stock" />In store</span>
            <span><i className="k-gap" />Missing for this week</span>
            <span><i className="k-need" />Week needs</span>
          </p>
        </header>
        <div className="level-list" tabIndex={0} role="region" aria-label="Stock levels">
          {!short.length && <p className="all-good">Nothing is about to run out. The store covers every meal still to be cooked in the next seven days.</p>}
          {groups.map((g) => (
            <div key={g.id} className={`group group-${g.id}${g.id === 'rest' && !showRest && out.length ? ' folded' : ''}`}>
              <h2>{g.title}</h2>
              <ul>
                {g.lines.map((l) => <Level key={l.ingredientId} line={l} fresh={filled.includes(l.ingredientId)} />)}
              </ul>
            </div>
          ))}
          {/* Narrow screens keep the shopping list within reach until the rest is asked for. */}
          {out.length > 0 && !showRest && rest.length > 0 && (
            <Button small className="show-rest" onClick={() => setShowRest(true)}>Show the other {rest.length} ingredients</Button>
          )}
        </div>
      </section>

      <section className="shopping" aria-labelledby="shop-h">
        <h2 id="shop-h">Shopping list</h2>
        <p className="how">The database adds what the week needs to the reorder level, then takes away what is in store.</p>
        {said && (
          <Notice tone={said.tone} title={said.title} actions={said.tone === 'done' && <Button small onClick={() => go('kitchen', 'service')}>Back to service</Button>}>
            {said.body}
          </Notice>
        )}
        {buy.length ? (
          <>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (arriving.length && !receive.busy) void take();
              }}
            >
              <ul>
                {buy.map((l) => (
                  <li key={l.ingredientId}>
                    <label htmlFor={`buy-${l.ingredientId}`}>{l.name}</label>
                    <input id={`buy-${l.ingredientId}`} type="number" inputMode="numeric" min="0" max="100000" step="any" value={qty(l)} onChange={(e) => setTyped({ ...typed, [l.ingredientId]: e.target.value })} />
                    <span>{l.unit}</span>
                    <em>{money((Math.max(0, Number(qty(l)) || 0) / 100) * l.pricePer100)}</em>
                  </li>
                ))}
              </ul>
              <footer>
                <p><span>Estimated cost</span> <b>{money(cost)}</b></p>
                <Button type="submit" variant="press" disabled={!arriving.length || receive.busy}>{receive.busy ? 'Receiving' : 'Receive delivery'}</Button>
              </footer>
            </form>
          </>
        ) : (
          <p className="nothing">Nothing to buy. Every ingredient is above its reorder level after this week's cooking.</p>
        )}
      </section>
    </div>
  );
}

function Level({ line: l, fresh }: { line: StockLine; fresh: boolean }) {
  const missing = shortBy(l);
  // Room for nearly twice what is wanted, so a comfortable stock and a thin one look different.
  const full = Math.max(l.stock * 1.05, (l.reserved + l.reorderAt) * 1.8) || 1;
  const pct = (n: number) => `${(n / full) * 100}%`;
  return (
    <li className={`level${missing ? ' is-short' : ''}${fresh ? ' fresh' : ''}`}>
      <strong>{l.name}</strong>
      <span className="bar" aria-hidden="true">
        <i className="have" style={{ width: pct(l.stock) }} />
        {missing > 0 && <i className="gap" style={{ left: pct(l.stock), width: pct(missing) }} />}
        {l.reserved > 0 && <i className="need" style={{ left: pct(l.reserved) }} />}
      </span>
      <span className="figures">
        <b>{amount(l.stock)}</b> {l.unit} in store, week needs {amount(l.reserved)} {l.unit}
      </span>
      <span className="state">{missing ? `Short by ${amount(missing)} ${l.unit}` : l.toBuy > 0 ? 'Running low' : 'Enough'}</span>
    </li>
  );
}
