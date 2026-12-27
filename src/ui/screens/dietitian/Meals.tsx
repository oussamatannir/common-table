import { useRef, useState } from 'react';
import type { Ingredient, MealDetail, RecipeLine, Slot } from '../../../contract.ts';
import { isDbError, useAction, useWrite } from '../../data.ts';
import { explain, list, num, SLOT_NAME, SLOTS } from '../../format.ts';
import { Button, Close, Dialog, Empty, Field, Left, Notice, Plate, Skeleton } from '../../kit/index.ts';
import { go } from '../../router.ts';
import './meals.css';

interface Line { ingredientId: number; quantity: number | '' }
interface Draft { mealId: number | null; name: string; description: string; slots: Slot[]; recipe: Line[] }

const NEW: Draft = { mealId: null, name: '', description: '', slots: [], recipe: [] };
const draftOf = (m: MealDetail): Draft => ({
  mealId: m.mealId, name: m.name, description: m.description, slots: m.slots,
  recipe: m.recipe.map((r) => ({ ingredientId: r.ingredientId, quantity: r.quantity })),
});

export default function Meals() {
  const meals = useAction('mealList', {});
  const pantry = useAction('ingredients', {});
  const failed = meals.error ?? pantry.error;
  if (!meals.data || !pantry.data) return failed ? <Empty title="The menu cannot be shown">{explain(failed)}</Empty> : <Skeleton rows={6} />;
  return <Menu meals={meals.data} pantry={pantry.data} />;
}

type Said = { tone: 'done' | 'refused'; title: string; body: string };

function Menu({ meals, pantry }: { meals: MealDetail[]; pantry: Ingredient[] }) {
  const [draft, setDraft] = useState<Draft>(() => (meals[0] ? draftOf(meals.find((m) => m.mine) ?? meals[0]) : NEW));
  const [open, setOpen] = useState(false); // phone: composer instead of the menu
  const [find, setFind] = useState('');
  const [leaving, setLeaving] = useState<Draft | null>(null);
  const [said, setSaid] = useState<Said | null>(null);
  const save = useWrite('saveMeal');
  const panel = useRef<HTMLElement>(null);

  const saved = meals.find((m) => m.mealId === draft.mealId);
  const readOnly = !!saved && !saved.mine;
  const dirty = JSON.stringify(draft) !== JSON.stringify(saved ? draftOf(saved) : NEW);

  function show(next: Draft) {
    setDraft(next);
    setSaid(null);
    setLeaving(null);
    setOpen(true);
    requestAnimationFrame(() => {
      panel.current?.scrollTo(0, 0);
      if (matchMedia('(max-width: 900px)').matches) scrollTo(0, 0);
      panel.current?.focus({ preventScroll: true });
    });
  }
  const pick = (next: Draft) => (next.mealId === draft.mealId ? setOpen(true) : dirty && !readOnly ? setLeaving(next) : show(next));

  const byId = new Map(pantry.map((i) => [i.ingredientId, i]));
  const sum = (of: (i: Ingredient) => number) => draft.recipe.reduce((t, l) => t + (of(byId.get(l.ingredientId)!) * (l.quantity || 0)) / 100, 0);
  const kcal = Math.round(sum((i) => i.kcalPer100));
  const allergens = [...new Set(draft.recipe.flatMap((l) => byId.get(l.ingredientId)!.allergens))].sort();
  const spare = pantry.filter((i) => !draft.recipe.some((l) => l.ingredientId === i.ingredientId));
  const missing = [
    draft.name.trim().length < 3 && 'a name of at least 3 letters',
    !draft.slots.length && 'a time of day',
    !draft.recipe.length && 'an ingredient',
    draft.recipe.some((l) => !l.quantity || l.quantity <= 0) && 'an amount for every ingredient',
  ].filter(Boolean) as string[];

  async function submit() {
    setSaid(null);
    try {
      const { data } = await save.run({ ...draft, recipe: draft.recipe as RecipeLine[] });
      setDraft(draftOf(data));
      setSaid({ tone: 'done', title: 'Saved to the menu', body: `${data.name}: ${num(data.kcal)} kcal, worked out by the database from the recipe.` });
    } catch (e) {
      const unsafe = isDbError(e) && e.code === 'CT001';
      setSaid({ tone: 'refused', title: explain(e), body: unsafe ? 'The database did not save the change. Change the recipe, or replace that meal on the plan first.' : 'The database did not save the change.' });
    }
  }

  const term = find.trim().toLowerCase();
  const shown = meals.filter((m) => !term || m.name.toLowerCase().includes(term));
  const set = (patch: Partial<Draft>) => (setDraft({ ...draft, ...patch }), setSaid(null));

  return (
    <div className={`meals-screen${open ? ' composing' : ''}`}>
      <section className="menu-list" aria-label="Menu">
        <header>
          <h1>Meals</h1>
          <input type="search" aria-label="Search meals" placeholder="Search meals" value={find} onChange={(e) => setFind(e.target.value)} />
          <Button onClick={() => pick(NEW)}>New meal</Button>
        </header>
        <p className="sr" role="status">{shown.length} meals shown</p>
        {shown.length ? (
          <ul className="shelf">
            {shown.map((m) => (
              <li key={m.mealId}>
                <button type="button" aria-pressed={m.mealId === draft.mealId} onClick={() => pick(draftOf(m))}>
                  <span className="dish-well"><Plate slug={m.slug} name={m.name} kcal={m.kcal} showKcal /></span>
                  <span className="name">{m.name}</span>
                  <small>{m.mine ? (m.allergens.length ? `Has ${list(m.allergens)}` : 'No allergens') : 'Read only'}</small>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <Empty title={meals.length ? 'No meal by that name' : 'The menu is empty'} action={meals.length ? <Button onClick={() => setFind('')}>Clear the search</Button> : undefined}>
            {meals.length ? 'Try part of the name.' : 'Write the first meal with the New meal button.'}
          </Empty>
        )}
      </section>

      <section className="composer" ref={panel} tabIndex={-1} aria-label={saved ? saved.name : 'New meal'}>
        <div className="composer-scroll">
          <Button variant="plain" small className="back" onClick={() => setOpen(false)}><Left /> Back to the menu</Button>
          <div className="composer-head">
          <div className="composer-top">
            <span className="preview">
              {saved ? <Plate slug={saved.slug} name={saved.name} size={96} /> : <Portions draft={draft} byId={byId} />}
            </span>
            <dl className="live" aria-label="Worked out from the recipe">
              <div className="kcal"><dt>kcal</dt><dd>{num(kcal)}</dd></div>
              <div><dt>Protein</dt><dd>{num(sum((i) => i.proteinPer100))} g</dd></div>
              <div><dt>Carbs</dt><dd>{num(sum((i) => i.carbsPer100))} g</dd></div>
              <div><dt>Fat</dt><dd>{num(sum((i) => i.fatPer100))} g</dd></div>
              <div><dt>Demo cost</dt><dd>${sum((i) => i.pricePer100).toFixed(2)}</dd></div>
            </dl>
          </div>
          <p className={`contains${allergens.length ? ' has' : ''}`}>{allergens.length ? <><i aria-hidden="true" />Contains {list(allergens)}</> : 'No allergens'}</p>
          </div>

          {readOnly ? (
            <>
              <h2>{saved.name}</h2>
              <p className="ro">Written by another dietitian. You can plan it for a client, but not change it.</p>
              {saved.description && <p>{saved.description}</p>}
              <ul className="ro-recipe">
                {saved.recipe.map((r) => <li key={r.ingredientId}><span>{r.name}</span><b>{num(r.quantity)} {r.unit}</b></li>)}
              </ul>
            </>
          ) : (
            <form onSubmit={(e) => (e.preventDefault(), void submit())} id="composer-form">
              <Field label="Name" value={draft.name} maxLength={60} onChange={(e) => set({ name: e.target.value })} autoComplete="off" />
              <Field label="Description" value={draft.description} maxLength={300} onChange={(e) => set({ description: e.target.value })} autoComplete="off" />
              <fieldset className="times">
                <legend>Time of day</legend>
                {SLOTS.map((s) => (
                  <label key={s}>
                    <input type="checkbox" checked={draft.slots.includes(s)} onChange={(e) => set({ slots: e.target.checked ? SLOTS.filter((x) => x === s || draft.slots.includes(x)) : draft.slots.filter((x) => x !== s) })} />
                    <span>{SLOT_NAME[s]}</span>
                  </label>
                ))}
              </fieldset>
              <h3>Ingredients in one portion</h3>
              <ul className="recipe">
                {draft.recipe.map((line, n) => {
                  const ing = byId.get(line.ingredientId)!;
                  return (
                    <li key={line.ingredientId}>
                      <span className="ing">{ing.name}{ing.allergens.length > 0 && <small>{list(ing.allergens)}</small>}</span>
                      <input type="number" inputMode="decimal" min="0" step="any" aria-label={`${ing.name}, amount in ${ing.unit}`} value={line.quantity} onChange={(e) => set({ recipe: draft.recipe.map((l, i) => (i === n ? { ...l, quantity: e.target.value === '' ? '' : Number(e.target.value) } : l)) })} />
                      <span className="u">{ing.unit}</span>
                      <button type="button" className="icon-btn" aria-label={`Take out ${ing.name}`} onClick={() => set({ recipe: draft.recipe.filter((_, i) => i !== n) })}><Close /></button>
                    </li>
                  );
                })}
              </ul>
              <select aria-label="Add an ingredient" value="" onChange={(e) => e.target.value && set({ recipe: [...draft.recipe, { ingredientId: Number(e.target.value), quantity: 100 }] })}>
                <option value="">Add an ingredient</option>
                {spare.map((i) => <option key={i.ingredientId} value={i.ingredientId}>{i.name}{i.allergens.length ? ` (${list(i.allergens)})` : ''}</option>)}
              </select>
              <p className="demo-price">Prices are made-up demo prices.</p>
            </form>
          )}
        </div>
        <div className="composer-foot">
          {said && (
            <Notice tone={said.tone} title={said.title} actions={said.tone === 'done' ? <Button small onClick={() => go('dietitian', 'clients')}>Plan it for a client</Button> : undefined}>
              {said.body}
            </Notice>
          )}
          {readOnly ? (
            <Button variant="press" onClick={() => go('dietitian', 'clients')}>Plan it for a client</Button>
          ) : (
            <>
              <div className="foot-row">
                <Button variant="press" type="submit" form="composer-form" disabled={!dirty || !!missing.length || save.busy}>{save.busy ? 'Saving' : draft.mealId ? 'Save changes' : 'Add to the menu'}</Button>
                {dirty && <Button variant="plain" onClick={() => set(saved ? draftOf(saved) : NEW)}>{saved ? 'Undo changes' : 'Clear'}</Button>}
              </div>
              {dirty && missing.length > 0 && <p className="still-needs">Still needs {list(missing)}.</p>}
            </>
          )}
        </div>
      </section>

      <Dialog open={!!leaving} onClose={() => setLeaving(null)} title="Leave without saving?">
        <p>Your changes to {draft.name.trim() || 'the new meal'} have not been saved.</p>
        <div className="dialog-actions">
          <Button variant="press" onClick={() => setLeaving(null)}>Keep editing</Button>
          <Button onClick={() => show(leaving!)}>Discard changes</Button>
        </div>
      </Dialog>
    </div>
  );
}

const SHADES = ['var(--rim)', 'var(--line)', 'var(--soft)', 'var(--tint)', 'var(--ink)'];

/** A meal with no photo yet: the plate is divided by the weight of what goes on it. */
function Portions({ draft, byId }: { draft: Draft; byId: Map<number, Ingredient> }) {
  const total = draft.recipe.reduce((t, l) => t + (l.quantity || 0), 0);
  let from = 0;
  const stops = draft.recipe.map((l, i) => {
    const to = from + ((l.quantity || 0) / (total || 1)) * 100;
    const stop = `${SHADES[i % SHADES.length]} ${from}% ${Math.max(from, to - 0.8)}%, var(--enamel) 0 ${to}%`;
    from = to;
    return stop;
  });
  const words = total ? draft.recipe.map((l) => `${byId.get(l.ingredientId)!.name} ${l.quantity || 0}`).join(', ') : 'empty';
  return (
    <span className="portions" role="img" aria-label={`Plate by weight: ${words}`}>
      <span style={total ? { background: `conic-gradient(${stops.join(', ')})` } : undefined} />
    </span>
  );
}
