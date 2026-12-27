import type { PGlite } from '@electric-sql/pglite';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { asRole } from './session.ts';
import { data, lina, maya, rami, rows, run, seeded, TODAY, MONDAY } from './testing.ts';

let db: PGlite;
beforeAll(async () => { db = await (await seeded()).copy(); }, 60000);
afterAll(() => db.close());

const mealId = async (slug: string) => (await rows<{ meal_id: number }>(db, 'select meal_id from meal where slug = $1', [slug]))[0]!.meal_id;

/** Runs statements as a role and always undoes them. */
const attempt = (role: 'app_client' | 'app_dietitian' | 'app_kitchen', who: number, ...sql: string[]) =>
  asRole(db, role, who, async (ctx) => {
    let last = 0;
    for (const s of sql) {
      const r = await ctx.query(s);
      last = r.rows.length || r.affectedRows || 0;
    }
    return last;
  }, { rollback: true }).then((r) => r.data);

describe('CT001 allergens', () => {
  test('refused on insert and on update, allowed for a safe meal', async () => {
    const pesto = await mealId('walnut-pesto-pasta');
    const sunday = { clientId: 5, day: '2027-03-07', slot: 'dinner' as const };
    await expect(run(db, maya, 'placeMeal', { ...sunday, mealId: pesto })).rejects.toMatchObject({
      code: 'CT001', message: 'Walnut pesto pasta contains walnuts. Lina Farah is allergic to tree nuts.', hint: expect.any(String),
    });
    await expect(run(db, lina, 'placeMeal', { clientId: 5, day: '2027-03-05', slot: 'dinner', mealId: pesto })).rejects.toMatchObject({ code: 'CT001' });
    const entry = await data(db, maya, 'placeMeal', { ...sunday, mealId: await mealId('lentil-soup') });
    expect(entry).toMatchObject({ status: 'planned', slug: 'lentil-soup' });
    await run(db, maya, 'removeEntry', { entryId: entry.entryId });
  });

  test('a new allergy or a changed recipe cannot make a planned meal unsafe', async () => {
    await expect(db.query(`insert into client_allergy select 5, allergen_id from allergen where name = 'fish'`)).rejects.toMatchObject({ code: 'CT001' });
    await expect(db.query(`insert into meal_ingredient select m.meal_id, i.ingredient_id, 10 from meal m, ingredient i
      where m.slug = 'apple-porridge' and i.name = 'Walnuts'`)).rejects.toMatchObject({ code: 'CT001' });
    await expect(db.query(`insert into ingredient_allergen select i.ingredient_id, a.allergen_id from ingredient i, allergen a
      where i.name = 'Apple' and a.name = 'tree nuts'`)).rejects.toMatchObject({ code: 'CT001' });
  });

  test('another dietitian learns nothing about the allergy', async () => {
    const pesto = await mealId('walnut-pesto-pasta');
    await expect(attempt('app_dietitian', 2, `insert into plan_entry (client_id, day, slot, meal_id) values (5, '2027-03-07', 'dinner', ${pesto})`))
      .rejects.toMatchObject({ code: '42501' });
  });
});

describe('CT002 stock', () => {
  test('a ticket that is short changes nothing at all', async () => {
    const tickets = await data(db, rami, 'service', { day: TODAY });
    const salmon = tickets.find((t) => t.short.includes('Salmon fillet'))!;
    const before = await rows(db, 'select ingredient_id, stock from ingredient order by 1');
    await expect(run(db, rami, 'advanceTicket', { entryId: salmon.entryId, to: 'cooking' })).rejects.toMatchObject({
      code: 'CT002', message: expect.stringMatching(/Salmon fillet \(needs \d+(\.\d+)? g, has 90 g\)/),
    });
    expect(await rows(db, 'select ingredient_id, stock from ingredient order by 1')).toEqual(before);

    await run(db, rami, 'receiveDelivery', { lines: [{ ingredientId: (await rows<{ ingredient_id: number }>(db, `select ingredient_id from ingredient where name = 'Salmon fillet'`))[0]!.ingredient_id, quantity: 1000 }] });
    const stockOf = async () => (await rows<{ stock: string }>(db, `select stock from ingredient where name = 'Salmon fillet'`))[0]!.stock;
    expect(Number(await stockOf())).toBe(1090);
    const cooking = await data(db, rami, 'advanceTicket', { entryId: salmon.entryId, to: 'cooking' });
    expect(cooking).toMatchObject({ status: 'cooking', short: [] });
    expect(Number(await stockOf())).toBe(950);
  });
});

describe('CT003 status and ownership', () => {
  test('tickets move one step at a time', async () => {
    const planned = (await data(db, rami, 'service', { day: TODAY })).find((t) => t.status === 'planned' && !t.short.length)!;
    await expect(run(db, rami, 'advanceTicket', { entryId: planned.entryId, to: 'served' })).rejects.toMatchObject({ code: 'CT003' });
    await expect(run(db, rami, 'advanceTicket', { entryId: planned.entryId, to: 'ready' })).rejects.toMatchObject({ code: 'CT003' });
    for (const to of ['cooking', 'ready', 'served'] as const) {
      expect((await data(db, rami, 'advanceTicket', { entryId: planned.entryId, to })).status).toBe(to);
    }
  });

  test('past days are closed, and meals that are not yours cannot be edited', async () => {
    const past = (await data(db, lina, 'week', { clientId: 5, weekStart: MONDAY })).entries[0]!;
    await expect(run(db, maya, 'removeEntry', { entryId: past.entryId })).rejects.toMatchObject({ code: 'CT003' });
    await expect(run(db, maya, 'placeMeal', { clientId: 5, day: past.day, slot: past.slot, mealId: await mealId('lentil-soup') })).rejects.toMatchObject({ code: 'CT003' });
    const granola = await mealId('almond-granola');
    await expect(run(db, maya, 'saveMeal', { mealId: granola, name: 'Mine now', description: '', slots: ['breakfast'], recipe: [{ ingredientId: 1, quantity: 100 }] }))
      .rejects.toMatchObject({ code: 'CT003' });
  });
});

describe('constraints', () => {
  test('one dietitian is never double booked; a declined time is free again', async () => {
    await expect(run(db, lina, 'requestVisit', { startsAt: '2027-03-03T09:45', note: null })).rejects.toMatchObject({ code: '23P01', constraint: 'visit_no_double_booking' });
    const tala = (await data(db, maya, 'dietitianToday', {})).requests[0]!;
    await run(db, maya, 'answerVisit', { visitId: tala.visitId, accept: false });
    await expect(run(db, maya, 'answerVisit', { visitId: tala.visitId, accept: true })).rejects.toMatchObject({ code: 'CT003' });
    expect((await data(db, lina, 'requestVisit', { startsAt: tala.startsAt, note: null })).status).toBe('requested');
  });

  test('office hours, weekdays and past days', async () => {
    await expect(run(db, lina, 'requestVisit', { startsAt: '2027-03-04T08:00', note: null })).rejects.toMatchObject({ code: '23514' });
    await expect(run(db, lina, 'requestVisit', { startsAt: '2027-03-06T10:00', note: null })).rejects.toMatchObject({ code: '23514' });
    await expect(run(db, lina, 'requestVisit', { startsAt: '2027-03-02T10:00', note: null })).rejects.toMatchObject({ code: 'CT003' });
  });

  test('stock, amounts and weights stay in range; a meal in use stays', async () => {
    await expect(db.query(`update ingredient set stock = -1 where ingredient_id = 1`)).rejects.toMatchObject({ code: '23514' });
    await expect(db.query(`update meal_ingredient set quantity = 0`)).rejects.toMatchObject({ code: '23514' });
    await expect(run(db, lina, 'logWeight', { kg: 7 })).rejects.toMatchObject({ code: '23514' });
    await expect(attempt('app_dietitian', 1, `delete from meal where slug = 'lemon-chicken'`)).rejects.toMatchObject({ code: '23001' });
  });
});

describe('row level security', () => {
  test('a client sees only their own rows', async () => {
    for (const table of ['weight_log', 'plan_entry', 'visit', 'client_allergy']) {
      expect(await attempt('app_client', 5, `select * from ${table} where client_id <> 5`), table).toBe(0);
    }
    expect(await attempt('app_client', 5, `select * from message where 5 not in (sender_id, recipient_id)`)).toBe(0);
    expect(await attempt('app_client', 5, `select * from client`)).toBe(1);
    expect(await attempt('app_client', 5, `update plan_entry set status = 'skipped' where client_id = 6`)).toBe(0);
    await expect(attempt('app_client', 5, `insert into weight_log values (6, app.today(), 60)`)).rejects.toMatchObject({ code: '42501' });
    await expect(attempt('app_client', 5, `select set_config('app.user_id', '6', true)`)).rejects.toMatchObject({ code: '42501' });
  });

  test('a dietitian sees only their own clients', async () => {
    expect(await attempt('app_dietitian', 1, 'select * from client')).toBe(8);
    expect(await attempt('app_dietitian', 2, 'select * from client')).toBe(4);
    expect(await attempt('app_dietitian', 2, 'select * from weight_log where client_id = 5')).toBe(0);
  });

  test.each(['weight_log', 'message', 'visit', 'client', 'person'])('the kitchen cannot read %s', async (table) => {
    await expect(attempt('app_kitchen', 3, `select * from ${table}`)).rejects.toMatchObject({ code: '42501' });
  });

  test('clients message only their own dietitian', async () => {
    await expect(run(db, lina, 'sendMessage', { to: 2, body: 'hello' })).rejects.toMatchObject({ code: '42501' });
    await expect(run(db, lina, 'sendMessage', { to: 6, body: 'hello' })).rejects.toMatchObject({ code: '42501' });
    const thread = await data(db, lina, 'sendMessage', { to: 1, body: '  Soup is perfect.  ' });
    expect(thread.at(-1)).toMatchObject({ mine: true, body: 'Soup is perfect.', senderName: 'Lina Farah' });
  });
});

describe('change signal', () => {
  test('fires for a committed write and not for a refused one', async () => {
    const heard: string[] = [];
    const stop = await db.listen('changed', (table) => heard.push(table));
    await run(db, lina, 'logWeight', { kg: 71.1 });
    await run(db, lina, 'logWeight', { kg: 7 }).catch(() => {});
    await new Promise((r) => setTimeout(r));
    expect(heard).toEqual(['weight_log']);
    await stop();
  });
});
