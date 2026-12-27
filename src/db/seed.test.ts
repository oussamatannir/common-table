import { statSync } from 'node:fs';
import type { PGlite } from '@electric-sql/pglite';
import { beforeAll, describe, expect, test } from 'vitest';
import { build, localDate, open, state } from './build.ts';
import { ENGINE_BYTES } from './protocol.ts';
import { data, lina, maya, rami, rows, seeded, TODAY, MONDAY } from './testing.ts';

let db: PGlite;
beforeAll(async () => { db = (await seeded()).base; }, 60000);

describe('seed', () => {
  test('the download percentage is worked out from the real file sizes', () => {
    const size = (file: string) => statSync(`node_modules/@electric-sql/pglite/dist/${file}`).size;
    expect(ENGINE_BYTES).toBe(size('pglite.wasm') + size('initdb.wasm') + size('pglite.data'));
  });

  test('a second visit finds the database current and builds nothing', async () => {
    expect(await state(db)).toBe('current');
    await db.query(`update app.meta set version = 'old'`);
    expect(await state(db)).toBe('outdated');
  });

  test('an interrupted first visit leaves nothing half built', async () => {
    const other = await open();
    await expect(build(other, 'not a date')).rejects.toThrow();
    expect(await state(other)).toBe('empty');
    await other.close();
  }, 30000);

  test('the demo day is the Wednesday of the week given', async () => {
    expect(await rows(db, 'select today::text from clock')).toEqual([{ today: TODAY }]);
    expect(localDate(new Date(2027, 0, 5))).toBe('2027-01-05');
  });

  test('people', async () => {
    const counts = await rows(db, 'select role::text, count(*)::int n from person group by role order by role::text');
    expect(counts).toEqual([{ role: 'client', n: 12 }, { role: 'cook', n: 2 }, { role: 'dietitian', n: 2 }]);
    const session = await data(db, lina, 'session', {});
    expect(session.people.slice(0, 3).map((p) => p.name)).toEqual(['Maya Haddad', 'Karim Daher', 'Rami Saliba']);
    expect(session.weekStart).toBe(MONDAY);
    const week = await data(db, lina, 'week', { clientId: 5, weekStart: MONDAY });
    expect(week.client).toMatchObject({ name: 'Lina Farah', age: 31, heightCm: 166, targetKcal: 1700, allergies: ['tree nuts'] });
    expect(week.weights.map((w) => w.kg)).toEqual([74, 73.6, 73.1, 73.2, 72.5, 72, 71.4]);
  });

  test('twenty meals with plausible calories, ingredients with sources', async () => {
    const meals = await rows<{ slug: string; kcal: number; slots: string[] }>(db, 'select slug, kcal, slots from meal_facts');
    expect(meals).toHaveLength(20);
    for (const m of meals) {
      const [low, high] = m.slots.includes('breakfast') ? [330, 450] : [430, 680];
      expect(m.kcal, m.slug).toBeGreaterThanOrEqual(low);
      expect(m.kcal, m.slug).toBeLessThanOrEqual(high);
    }
    const [n] = await rows<{ total: number; sourced: number }>(db,
      `select count(*)::int total, count(*) filter (where fdc_id is not null or source like 'approximate%')::int sourced from ingredient`);
    expect(n!.total).toBeGreaterThanOrEqual(45);
    expect(n!.sourced).toBe(n!.total);
  });

  test("Lina's week is full except Sunday dinner, and days sit under her target", async () => {
    const week = await data(db, lina, 'week', { clientId: 5, weekStart: MONDAY });
    expect(week.entries).toHaveLength(20);
    expect(week.entries.some((e) => e.day === '2027-03-07' && e.slot === 'dinner')).toBe(false);
    for (let d = 1; d <= 6; d++) {
      const total = week.entries.filter((e) => e.day === `2027-03-0${d}`).reduce((s, e) => s + e.kcal, 0);
      expect(total).toBeGreaterThan(1400);
      expect(total).toBeLessThanOrEqual(1700);
    }
  });

  test('today is partly done, some stock is short and one ticket cannot start', async () => {
    const tickets = await data(db, rami, 'service', { day: TODAY });
    expect(new Set(tickets.map((t) => t.status))).toEqual(new Set(['served', 'ready', 'cooking', 'planned']));
    expect(tickets.some((t) => t.short.includes('Salmon fillet'))).toBe(true);
    const stock = await data(db, rami, 'stock', {});
    expect(stock.filter((s) => s.stock < s.reserved).length).toBeGreaterThanOrEqual(3);
  });

  test('Maya has visits today, two requests and reasons to look at clients', async () => {
    const today = await data(db, maya, 'dietitianToday', {});
    expect(today.visits.length).toBeGreaterThanOrEqual(2);
    expect(today.requests).toHaveLength(2);
    expect(new Set(today.attention.map((a) => a.kind))).toEqual(new Set(['gaps', 'weight_up', 'ending', 'no_visit']));
  });

  test.each(['2026-12-27', '2027-07-18', '2028-02-29'])('the seed also builds in the week of %s', async (date) => {
    const other = await open();
    await build(other, date);
    const bad = await rows(other, `select 1 from plan_entry p join client_allergy c using (client_id)
      join meal_facts f using (meal_id) join allergen a using (allergen_id) where a.name = any (f.allergens)`);
    expect(bad).toEqual([]);
    const tickets = await rows(other, `select 1 from kitchen_ticket where day = app.today() and 'Salmon fillet' = any (short)`);
    expect(tickets.length).toBeGreaterThan(0);
    await other.close();
  }, 30000);
});
