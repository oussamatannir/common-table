import type { PGlite } from '@electric-sql/pglite';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import type { ActionName, Actions, Actor } from '../contract.ts';
import { data, karim, lina, maya, nour, rami, rows, run, seeded, TODAY, MONDAY } from './testing.ts';

let db: PGlite;
let copy: () => Promise<PGlite>;
beforeAll(async () => {
  const s = await seeded();
  copy = s.copy;
  db = await s.copy();
}, 60000);
afterAll(() => db.close());

const refused = <A extends ActionName>(actor: Actor, action: A, args: Actions[A][0]) =>
  expect(run(db, actor, action, args), `${actor.role} ${actor.personId} ${action}`).rejects.toMatchObject({
    code: expect.stringMatching(/^(42501|CT003)$/), sql: expect.any(Array),
  });

const entryOf = async (where: string) =>
  (await rows<{ entry_id: number }>(db, `select entry_id from plan_entry where ${where} order by day, slot limit 1`))[0]!.entry_id;

describe('refused roles change nothing', () => {
  test('dietitian actions', async () => {
    const future = await entryOf(`client_id = 5 and day > '${TODAY}'`);
    for (const actor of [lina, rami]) {
      await refused(actor, 'dietitianToday', {});
      await refused(actor, 'clients', {});
      await refused(actor, 'removeEntry', { entryId: future });
      await refused(actor, 'fillGaps', { clientId: 5, weekStart: MONDAY });
      await refused(actor, 'answerVisit', { visitId: 13, accept: true });
      await refused(actor, 'mealList', {});
      await refused(actor, 'ingredients', {});
      await refused(actor, 'saveMeal', { mealId: null, name: 'Sneaky', description: '', slots: ['lunch'], recipe: [{ ingredientId: 1, quantity: 1 }] });
    }
    await refused(karim, 'week', { clientId: 5, weekStart: MONDAY });
    await refused(karim, 'fillGaps', { clientId: 5, weekStart: MONDAY });
    await refused(karim, 'removeEntry', { entryId: future });
  });

  test('kitchen actions', async () => {
    const today = await entryOf(`day = '${TODAY}' and status = 'planned' and client_id = 5`);
    for (const actor of [lina, maya]) {
      await refused(actor, 'service', { day: TODAY });
      await refused(actor, 'advanceTicket', { entryId: today, to: 'cooking' });
      await refused(actor, 'stock', {});
      await refused(actor, 'receiveDelivery', { lines: [{ ingredientId: 1, quantity: 5 }] });
    }
  });

  test('client actions', async () => {
    const mine = await entryOf(`client_id = 5 and day > '${TODAY}'`);
    for (const actor of [maya, rami, nour]) {
      await refused(actor, 'skipEntry', { entryId: mine });
      await refused(actor, 'setNote', actor === maya ? { entryId: 999999, note: 'x' } : { entryId: mine, note: 'x' });
    }
    for (const actor of [maya, rami]) {
      await refused(actor, 'logWeight', { kg: 70 });
      await refused(actor, 'freeTimes', { day: TODAY });
      await refused(actor, 'requestVisit', { startsAt: '2027-03-04T09:00', note: null });
    }
    await refused(rami, 'myVisits', {});
    await refused(rami, 'week', { clientId: 5, weekStart: MONDAY });
    await refused(rami, 'messages', { withPerson: 1 });
    await refused(nour, 'week', { clientId: 5, weekStart: MONDAY });
    await refused(rami, 'placeMeal', { clientId: 5, day: '2027-03-05', slot: 'lunch', mealId: 1 });
  });
});

describe('allowed roles', () => {
  test('reads', async () => {
    const week = await data(db, maya, 'week', { clientId: 5, weekStart: MONDAY });
    expect(week.meals).toHaveLength(20);
    expect(week.meals.find((m) => m.slug === 'almond-granola')!.blockedBy).toEqual(['tree nuts']);
    expect(week.nextVisit).toMatchObject({ startsAt: '2027-03-05T10:00' });
    expect(week.meals.find((m) => m.slug === 'herb-salmon')!.portionsLeft).toBe(0);
    expect((await data(db, maya, 'clients', {})).find((c) => c.clientId === 5)).toMatchObject({ filled: 20, slots: 21, latestKg: 71.4, changeKg: -2.6 });
    expect((await data(db, karim, 'clients', {}))).toHaveLength(4);
    const list = await data(db, maya, 'mealList', {});
    expect(list.find((m) => m.slug === 'almond-granola')!.mine).toBe(false);
    expect(list[0]!.recipe[0]).toEqual({ ingredientId: expect.any(Number), name: expect.any(String), quantity: expect.any(Number), unit: 'g' });
    expect((await data(db, maya, 'ingredients', {})).find((i) => i.name === 'Soy sauce')!.allergens).toEqual(['gluten', 'soy']);
    expect((await data(db, lina, 'messages', { withPerson: 1 })).length).toBe(4);
    expect((await data(db, lina, 'myVisits', {})).every((v) => v.clientId === 5)).toBe(true);
    const free = await data(db, lina, 'freeTimes', { day: TODAY });
    expect(free).toContain('09:00');
    expect(free).not.toContain('09:30');
    expect(await data(db, lina, 'freeTimes', { day: '2027-03-06' })).toEqual([]);
  });

  test('a made-up seat or action is refused', async () => {
    for (const role of ['constructor', 'toString', '__proto__', 'app_kitchen; reset role'])
      await expect(run(db, { role: role as Actor['role'], personId: 1 }, 'ask', { sql: 'select 1' }), role).rejects.toMatchObject({ code: '42501' });
    for (const action of ['constructor', 'toString', '__proto__'])
      await expect(run(db, lina, action as ActionName, {} as never), action).rejects.toMatchObject({ code: '42501' });
  });

  test('every result says what ran and as whom', async () => {
    const result = await run(db, lina, 'week', { clientId: 5, weekStart: MONDAY });
    expect(result.ranAs).toBe('app_client');
    expect(result.sql.map((s) => s.sql)).toEqual(expect.arrayContaining(['begin', 'set local role app_client', 'commit']));
    expect(result.sql.some((s) => s.rows === 20)).toBe(true);
  });

  test('plan changes, notes, swaps and skips', async () => {
    const future = await entryOf(`client_id = 5 and day = '2027-03-05' and slot = 'lunch'`);
    expect((await data(db, lina, 'setNote', { entryId: future, note: 'Less salt' })).note).toBe('Less salt');
    expect((await data(db, maya, 'setNote', { entryId: future, note: '  ' })).note).toBeNull();
    const soup = (await rows<{ meal_id: number }>(db, `select meal_id from meal where slug = 'lentil-soup'`))[0]!.meal_id;
    expect((await data(db, lina, 'placeMeal', { clientId: 5, day: '2027-03-05', slot: 'lunch', mealId: soup })).slug).toBe('lentil-soup');
    await refused(lina, 'placeMeal', { clientId: 5, day: '2027-03-07', slot: 'dinner', mealId: soup });
    expect((await data(db, lina, 'skipEntry', { entryId: future })).status).toBe('skipped');
    await refused(lina, 'skipEntry', { entryId: future });
    expect((await data(db, maya, 'placeMeal', { clientId: 5, day: '2027-03-05', slot: 'lunch', mealId: soup })).status).toBe('planned');
  });

  test('weight, visits, delivery, a new meal', async () => {
    const points = await data(db, lina, 'logWeight', { kg: 71.2 });
    expect((await data(db, lina, 'logWeight', { kg: 71 })).length).toBe(points.length);
    expect((await data(db, lina, 'requestVisit', { startsAt: '2027-03-08T10:30', note: 'After work' })).status).toBe('requested');
    const before = (await data(db, rami, 'stock', {})).find((s) => s.ingredientId === 1)!;
    const after = await data(db, rami, 'receiveDelivery', { lines: [{ ingredientId: 1, quantity: 100 }, { ingredientId: 1, quantity: 50 }] });
    expect(after.find((s) => s.ingredientId === 1)!.stock).toBe(before.stock + 150);
    await expect(run(db, rami, 'receiveDelivery', { lines: [{ ingredientId: 1, quantity: -5 }] })).rejects.toMatchObject({ code: '23514' });

    const ids = Object.fromEntries((await data(db, maya, 'ingredients', {})).map((i) => [i.name, i.ingredientId]));
    const meal = await data(db, maya, 'saveMeal', { mealId: null, name: 'Egg and potato bowl', description: 'Simple.', slots: ['lunch'],
      recipe: [{ ingredientId: ids['Egg']!, quantity: 100 }, { ingredientId: ids['Potato']!, quantity: 200 }] });
    expect(meal).toMatchObject({ slug: 'egg-and-potato-bowl', kcal: 297, allergens: ['eggs'], mine: true });
    const changed = await data(db, maya, 'saveMeal', { mealId: meal.mealId, name: 'Potato bowl', description: '', slots: ['dinner'],
      recipe: [{ ingredientId: ids['Potato']!, quantity: 300 }] });
    expect(changed).toMatchObject({ kcal: 231, allergens: [], slots: ['dinner'] });
    await expect(run(db, maya, 'saveMeal', { mealId: meal.mealId, name: 'Potato bowl', description: '', slots: ['dinner'], recipe: [] })).rejects.toMatchObject({ code: 'CT003' });
  });

  test('next day closes today and moves the clock', async () => {
    const own = await copy();
    const session = await data(own, rami, 'nextDay', {});
    expect(session.today).toBe('2027-03-04');
    const statuses = await rows<{ status: string }>(own, `select distinct status::text from plan_entry where day = '${TODAY}' order by 1`);
    expect(statuses.map((s) => s.status)).toEqual(['served', 'skipped']);
    await own.close();
  }, 30000);
});

describe('fill the gaps', () => {
  test('adds only safe, suitable meals, not repeated within two days', async () => {
    const own = await copy();
    await own.exec(`delete from plan_entry where day >= '${TODAY}' and status = 'planned'`);
    let total = 0;
    for (let id = 5; id <= 16; id++) {
      const actor = id <= 12 ? maya : karim;
      const added = await data(own, actor, 'fillGaps', { clientId: id, weekStart: MONDAY });
      total += added.length;
      expect(added.every((e) => e.day >= TODAY && e.status === 'planned')).toBe(true);
    }
    expect(total).toBeGreaterThan(150);
    const unsafe = await rows(own, `select 1 from plan_entry p join client_allergy c using (client_id) join allergen a using (allergen_id)
      join meal_facts f using (meal_id) where a.name = any (f.allergens) or not (p.slot::text = any (f.slots))`);
    expect(unsafe).toEqual([]);
    const repeats = await rows(own, `select 1 from plan_entry a join plan_entry b using (client_id, meal_id)
      where a.entry_id <> b.entry_id and a.day >= '${TODAY}' and abs(a.day - b.day) <= 2`);
    expect(repeats).toEqual([]);
    const days = await rows<{ diff: number }>(own, `select sum(f.kcal) - c.target_kcal as diff from plan_entry p join meal_facts f using (meal_id)
      join client c on c.person_id = p.client_id where p.day > '${TODAY}' group by p.client_id, p.day, c.target_kcal having count(*) = 3`);
    for (const d of days) {
      expect(Number(d.diff)).toBeLessThan(200);
      expect(Number(d.diff)).toBeGreaterThan(-450);
    }
    expect(await data(own, maya, 'fillGaps', { clientId: 5, weekStart: MONDAY })).toEqual([]);
    await own.close();
  }, 30000);
});
