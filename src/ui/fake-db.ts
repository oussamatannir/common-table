// Development stand-in for the real database, used only with `npm run dev` and ?fake in the address.
// ?fake=blocked and ?fake=failed show those boot states. Nothing is saved.
import type { Actions, ActionName, Actor, Db, DbErrorShape, PlanEntry, Result, Slot, Visit, WeekView } from '../contract.ts';
import { addDays, list, mondayOf, SLOTS } from './format.ts';

const now = new Date().toISOString().slice(0, 10);
let today = addDays(mondayOf(now), 2);

type M = [slug: string, name: string, slots: string, kcal: number, allergens: string[], left: number];
const MEALS: WeekView['meals'] = (
  [
    ['yogurt-berries', 'Yogurt, berries and oats', 'b', 380, ['Milk'], 14], ['avocado-egg-toast', 'Avocado and egg toast', 'b', 420, ['Egg', 'Gluten'], 9],
    ['apple-porridge', 'Apple cinnamon porridge', 'b', 350, ['Gluten'], 20], ['almond-granola', 'Almond granola bowl', 'b', 410, ['Tree nuts', 'Milk'], 11],
    ['shakshuka', 'Shakshuka', 'b', 390, ['Egg'], 8], ['banana-pancakes', 'Banana pancakes', 'b', 460, ['Egg', 'Gluten'], 0],
    ['lemon-chicken', 'Lemon chicken and green beans', 'ld', 510, [], 8], ['lentil-soup', 'Lentil and vegetable soup', 'ld', 460, [], 16],
    ['quinoa-salad', 'Quinoa and vegetable salad', 'ld', 480, [], 12], ['halloumi-salad', 'Halloumi and mushroom salad', 'ld', 540, ['Milk'], 7],
    ['herb-salmon', 'Baked salmon with herbs', 'ld', 620, ['Fish'], 3], ['chickpea-curry', 'Chickpea curry and rice', 'ld', 590, [], 13],
    ['beef-peppers', 'Beef and pepper stir-fry', 'ld', 640, [], 6], ['walnut-pesto-pasta', 'Walnut pesto pasta', 'ld', 660, ['Tree nuts', 'Gluten', 'Milk'], 10],
    ['fattoush', 'Fattoush', 'ld', 340, ['Gluten'], 15], ['tuna-nicoise', 'Tuna nicoise salad', 'ld', 500, ['Fish', 'Egg'], 5],
    ['shrimp-rice', 'Shrimp and artichoke rice', 'ld', 560, ['Shellfish'], 6], ['stuffed-peppers', 'Stuffed peppers', 'ld', 520, [], 9],
    ['chicken-skewers', 'Chicken skewers and rice', 'ld', 530, [], 11], ['falafel-plate', 'Falafel plate with tahini', 'ld', 610, ['Sesame'], 10],
  ] as M[]
).map(([slug, name, s, kcal, allergens, portionsLeft], i) => ({
  mealId: i + 1, slug, name, description: '', slots: (s === 'b' ? ['breakfast'] : ['lunch', 'dinner']) as Slot[], kcal, proteinG: 0, carbsG: 0, fatG: 0, cost: 0, allergens, portionsLeft,
  blockedBy: allergens.filter((a) => a === 'Tree nuts'),
}));
const meal = (slug: string) => MEALS.find((m) => m.slug === slug)!;

const client = { clientId: 3, name: 'Lina Farah', age: 31, heightCm: 166, targetKcal: 1700, allergies: ['Tree nuts'], dietitianId: 1, dietitianName: 'Maya Haddad', endsOn: addDays(now, 60) };
const people = [{ personId: 1, name: 'Maya Haddad', role: 'dietitian' as const }, { personId: 2, name: 'Rami Saliba', role: 'kitchen' as const }, { personId: 3, name: 'Lina Farah', role: 'client' as const }];

let nextId = 1;
let entries: PlanEntry[] = [];
function entry(day: string, slot: Slot, slug: string): PlanEntry {
  const m = meal(slug);
  return { entryId: nextId++, clientId: 3, day, slot, status: day < today ? 'served' : 'planned', note: null, mealId: m.mealId, slug, mealName: m.name, kcal: m.kcal };
}
function seed() {
  today = addDays(mondayOf(now), 2);
  const rows = [
    ['yogurt-berries', 'lemon-chicken', 'chickpea-curry'], ['avocado-egg-toast', 'lentil-soup', 'herb-salmon'], ['apple-porridge', 'quinoa-salad', 'beef-peppers'],
    ['yogurt-berries', 'halloumi-salad', 'chickpea-curry'], ['shakshuka', 'lemon-chicken', 'beef-peppers'], ['apple-porridge', 'lentil-soup', 'herb-salmon'], ['yogurt-berries', 'quinoa-salad', ''],
  ];
  entries = rows.flatMap((r, d) => r.flatMap((slug, i) => (slug ? [entry(addDays(mondayOf(now), d), SLOTS[i]!, slug)] : [])));
}
seed();

const weights = () => [74, 73.6, 73.1, 73.2, 72.5, 72, 71.4].map((kg, i) => ({ day: addDays(mondayOf(now), (i - 6) * 7), kg }));
const visit = (): Visit => ({ visitId: 1, clientId: 3, clientName: client.name, startsAt: `${addDays(mondayOf(now), 5)}T10:30`, minutes: 30, status: 'accepted', note: null });

const fail = (code: string, message: string): never => {
  throw { code, message, sql: [] } satisfies DbErrorShape;
};
function put(day: string, slot: Slot, mealId: number): PlanEntry {
  const m = MEALS.find((x) => x.mealId === mealId)!;
  if (m.blockedBy.length) fail('CT001', `${m.name} contains ${list(m.blockedBy)}. Lina is allergic to ${list(m.blockedBy)}.`);
  const old = entries.find((e) => e.day === day && e.slot === slot);
  if (old?.mealId === mealId) return old;
  if (m.portionsLeft < 1) fail('CT002', `There is not enough stock for another ${m.name.toLowerCase()}.`);
  if (old) MEALS.find((x) => x.mealId === old.mealId)!.portionsLeft++;
  m.portionsLeft--;
  const added = entry(day, slot, m.slug);
  entries = [...entries.filter((e) => e !== old), added];
  return added;
}

type Handlers = { [A in ActionName]?: (args: Actions[A][0]) => Actions[A][1] };
const session = () => ({ today, weekStart: mondayOf(today), people });
const handlers: Handlers = {
  session,
  nextDay: () => {
    entries = entries.map((e) => (e.day === today && e.status === 'planned' ? { ...e, status: 'served' } : e));
    today = addDays(today, 1);
    return session();
  },
  clients: () => [{ ...client, filled: entries.filter((e) => e.day >= mondayOf(today) && e.day < addDays(mondayOf(today), 7)).length, slots: 21, latestKg: 71.4, changeKg: -2.6, nextVisit: visit().startsAt }],
  week: ({ weekStart }) => ({
    client, weekStart, today, weights: weights(), nextVisit: visit(), meals: MEALS.map((m) => ({ ...m })),
    entries: entries.filter((e) => e.day >= weekStart && e.day < addDays(weekStart, 7)),
  }),
  placeMeal: ({ day, slot, mealId }) => put(day, slot, mealId),
  removeEntry: ({ entryId }) => {
    const old = entries.find((e) => e.entryId === entryId);
    if (old) MEALS.find((x) => x.mealId === old.mealId)!.portionsLeft++;
    entries = entries.filter((e) => e.entryId !== entryId);
    return null;
  },
  fillGaps: ({ weekStart }) => {
    const added: PlanEntry[] = [];
    for (let d = 0; d < 7; d++) {
      const day = addDays(weekStart, d);
      for (const slot of SLOTS) {
        if (day < today || entries.some((e) => e.day === day && e.slot === slot)) continue;
        const left = client.targetKcal - entries.filter((e) => e.day === day).reduce((t, e) => t + e.kcal, 0);
        const pick = MEALS.filter((m) => m.slots.includes(slot) && !m.blockedBy.length && m.portionsLeft > 0).sort((a, b) => Math.abs(a.kcal - left) - Math.abs(b.kcal - left))[0];
        if (pick) added.push(put(day, slot, pick.mealId));
      }
    }
    return added;
  },
};

const SQL: Partial<Record<ActionName, string>> = {
  week: 'SELECT e.day, e.slot, m.name, m.kcal\nFROM   plan_entry e\nJOIN   meal_facts m USING (meal_id)\nWHERE  e.client_id = $1\n  AND  e.day BETWEEN $2 AND $2::date + 6\nORDER  BY e.day, e.slot;',
  placeMeal: "INSERT INTO plan_entry (client_id, day, slot, meal_id)\nVALUES ($1, $2, $3, $4)\nON CONFLICT (client_id, day, slot)\nDO UPDATE SET meal_id = excluded.meal_id\nRETURNING *; -- a trigger checks allergies and stock",
  removeEntry: 'DELETE FROM plan_entry WHERE entry_id = $1;',
};
const listeners = new Set<(tables: string[]) => void>();
const READS = new Set<ActionName>(['session', 'clients', 'week']);
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const mode = new URLSearchParams(location.search).get('fake');
let taken = false;

export const db: Db = {
  async boot(onProgress) {
    if (mode === 'blocked' && !taken) return onProgress({ step: 'blocked' });
    if (mode === 'failed') return onProgress({ step: 'failed', message: 'Stand-in failure for the failed state.' });
    for (const step of ['download', 'start', 'schema', 'people', 'ready'] as const) {
      onProgress({ step, firstVisit: true });
      await wait(mode === 'slow' ? 2500 : 120);
    }
  },
  async takeOver() {
    taken = true;
  },
  async run<A extends ActionName>(actor: Actor, action: A, args: Actions[A][0]): Promise<Result<Actions[A][1]>> {
    await wait(40);
    const handler = handlers[action] as ((a: Actions[A][0]) => Actions[A][1]) | undefined;
    const sql = [{ sql: SQL[action] ?? `-- ${action}: stand-in database, no SQL`, params: Object.values(args), rows: 1, ms: 2 }];
    if (!handler) return fail('UI', `The stand-in database does not do ${action} yet.`);
    let data: Actions[A][1];
    try {
      data = handler(args);
    } catch (e) {
      throw { ...(e as DbErrorShape), sql };
    }
    if (!READS.has(action)) listeners.forEach((l) => l(['plan_entry']));
    return { data, sql, ms: 3, ranAs: `app_${actor.role}` };
  },
  onChange(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  async reset() {
    seed();
    listeners.forEach((l) => l(['*']));
  },
};
