import { useState } from 'react';
import type { StockLine } from '../../../contract.ts';
import { isDbError, useAction, useWrite } from '../../data.ts';
import { num } from '../../format.ts';
import { Button, Empty, Notice, Segmented, Skeleton } from '../../kit/index.ts';
import { go } from '../../router.ts';
import './stock.css';

type Filter = 'short' | 'buy' | 'all';
const shortBy = (l: StockLine) => Math.max(0, l.reserved - l.stock);
const money = (n: number) => `$${n.toFixed(2)}`;
/** Whole grams, rounded so that a part gram still counts. */
const amount = (n: number) => num(Math.ceil(n - 0.001));

export default function Stock() {
  const stock = useAction('stock', {});
  const receive = useWrite('receiveDelivery');
  const [filter, setFilter] = useState<Filter | null>(null);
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
  const view = filter ?? (short.length ? 'short' : buy.length ? 'buy' : 'all');
  const shown = view === 'short' ? short : view === 'buy' ? buy : lines;
  const qty = (l: StockLine) => typed[l.ingredientId] ?? String(l.toBuy);
  const arriving = buy.map((l) => ({ ingredientId: l.ingredientId, quantity: Number(qty(l)) })).filter((l) => l.quantity > 0);
  const cost = buy.reduce((t, l) => t + (Math.max(0, Number(qty(l)) || 0) / 100) * l.pricePer100, 0);

  async function take() {
    setSaid(null);
    try {
      await receive.run({ lines: arriving });
      setFilled(arriving.map((a) => a.ingredientId));
      setTyped({});
      setFilter('all');
      setSaid({ tone: 'done', title: 'Delivery received', body: `${arriving.length} ${arriving.length === 1 ? 'ingredient' : 'ingredients'} added to stock. Waiting tickets can start now.` });
    } catch (e) {
      setSaid({ tone: 'refused', title: isDbError(e) ? e.message : String(e), body: 'Nothing was added. Check the amounts and try again.' });
    }
  }

  // Rows that just received stock come first, so the change is in view.
  const ordered = view === 'all' && filled.length ? [...shown].sort((a, b) => Number(filled.includes(b.ingredientId)) - Number(filled.includes(a.ingredientId))) : shown;

  return (
    <div className="stock-screen">
      <section className="levels" aria-labelledby="stock-h">
        <header>
          <h1 id="stock-h">Stock</h1>
          <Segmented
            label="Which ingredients"
            value={view}
            onChange={setFilter}
            options={[
              { value: 'short', label: `Will run out (${short.length})` },
              { value: 'buy', label: `To buy (${buy.length})` },
              { value: 'all', label: `All (${lines.length})` },
            ]}
          />
          <p className="legend" aria-hidden="true">
            <span><i className="k-stock" />In store</span>
            <span><i className="k-gap" />Missing for this week</span>
            <span><i className="k-need" />Week needs</span>
          </p>
        </header>
        {ordered.length ? (
          <ul className="level-list" tabIndex={0} aria-label="Stock levels">
            {ordered.map((l) => <Level key={l.ingredientId} line={l} fresh={filled.includes(l.ingredientId)} />)}
          </ul>
        ) : (
          <Empty title="Nothing is about to run out" action={<Button onClick={() => setFilter('all')}>Show all ingredients</Button>}>
            What is in store covers every meal still to be cooked in the next seven days.
          </Empty>
        )}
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
