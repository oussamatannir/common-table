import type { PGlite } from '@electric-sql/pglite';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { asRole } from './session.ts';
import { data, lina, maya, nour, rami, rows, run, seeded, TODAY, MONDAY } from './testing.ts';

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
    expect(Number(await stockOf())).toBe(920);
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

describe('closing the day and taking back a skip', () => {
  const dinner = async (own: PGlite, day: string) =>
    (await data(own, lina, 'week', { clientId: 5, weekStart: MONDAY })).entries.find((e) => e.day === day && e.slot === 'dinner')!;
  const unskip = (own: PGlite, who: typeof lina, e: { day: string; mealId: number }) =>
    run(own, who, 'placeMeal', { clientId: 5, day: e.day, slot: 'dinner', mealId: e.mealId });

  test('an unanswered visit request is declined once its day has passed, a later one stays open', async () => {
    const own = await (await seeded()).copy();
    const requests = async () => (await data(own, maya, 'dietitianToday', {})).requests.map((v) => v.startsAt.slice(0, 10));
    expect(await requests()).toEqual(['2027-03-04', '2027-03-08']);
    await run(own, rami, 'nextDay', {});
    expect(await requests()).toEqual(['2027-03-04', '2027-03-08']);
    await run(own, rami, 'nextDay', {});
    expect(await requests()).toEqual(['2027-03-08']);
    expect((await rows<{ status: string }>(own, `select status::text from visit where starts_at::date = '2027-03-04' and client_id = 12`))[0]!.status).toBe('declined');
    await own.close();
  }, 60000);

  test('a client takes back their own skip while the day is open, and only then', async () => {
    const own = await (await seeded()).copy();
    const before = await dinner(own, TODAY);
    await run(own, lina, 'skipEntry', { entryId: before.entryId });
    const sql = `update plan_entry set status = 'planned' where entry_id = ${before.entryId}`;
    const touched = (who: number) =>
      asRole(own, 'app_client', who, async (ctx) => (await ctx.query(sql)).affectedRows, { rollback: true }).then((r) => r.data);

    await expect(unskip(own, nour, before)).rejects.toMatchObject({ code: '42501' });
    expect(await touched(6)).toBe(0);

    expect((await unskip(own, lina, before)).data).toMatchObject({ status: 'planned', note: before.note });

    await run(own, lina, 'skipEntry', { entryId: before.entryId });
    await run(own, rami, 'nextDay', {});
    await expect(unskip(own, lina, before)).rejects.toMatchObject({ code: 'CT003' });
    expect(await touched(5)).toBe(0);
    expect((await dinner(own, TODAY)).status).toBe('skipped');
    await own.close();
  }, 60000);
});

describe('CT001 says nothing about another dietitian\'s client', () => {
  /** A dish by `author`, planned in this order for `clients`, who are all allergic to an ingredient not in it yet. */
  const editRecipe = (author: number, clients: number[]) =>
    asRole(db, 'app_dietitian', author, (ctx) => ctx.query(`insert into meal_ingredient (meal_id, ingredient_id, quantity)
      select m.meal_id, i.ingredient_id, 10 from meal m, ingredient i where m.slug = 'test-dish' and i.name = 'Kiwi'`), {
      rollback: true,
      setup: async (ctx) => {
        await ctx.query(`insert into allergen (name) values ('kiwi')`);
        await ctx.query(`insert into ingredient (name, kcal_per_100, protein_per_100, carbs_per_100, fat_per_100, price_per_100, source)
          values ('Kiwi', 60, 1, 14, 1, 1, 'test')`);
        await ctx.query(`insert into ingredient_allergen select i.ingredient_id, a.allergen_id from ingredient i, allergen a
          where i.name = 'Kiwi' and a.name = 'kiwi'`);
        await ctx.query(`insert into meal (slug, name, created_by) values ('test-dish', 'Test dish', ${author})`);
        for (const [n, client] of clients.entries()) {
          await ctx.query(`insert into client_allergy select ${client}, allergen_id from allergen where name = 'kiwi'`);
          await ctx.query(`delete from plan_entry where client_id = ${client} and day = app.today() + ${n + 1} and slot = 'dinner'`);
          await ctx.query(`insert into plan_entry (client_id, day, slot, meal_id)
            select ${client}, app.today() + ${n + 1}, 'dinner', meal_id from meal where slug = 'test-dish'`);
        }
      },
    });

  test('the refusal names no client, meal, day or allergy', async () => {
    await expect(editRecipe(2, [5])).rejects.toMatchObject({
      code: 'CT001', message: 'This would make a planned meal unsafe for a client of another dietitian.',
    });
  });

  test('the caller\'s own client is named first, even when another clash comes sooner', async () => {
    const theirs = (await rows<{ person_id: number }>(db, 'select min(person_id) as person_id from client where dietitian_id = 2'))[0]!.person_id;
    await expect(editRecipe(1, [theirs, 5])).rejects.toMatchObject({ code: 'CT001', message: expect.stringContaining('Lina Farah has Test dish') });
  });
});

describe('who and when come from the database', () => {
  const inserted = <T>(role: 'app_client' | 'app_kitchen', who: number, insert: string, read: string) =>
    asRole(db, role, who, async (ctx) => {
      await ctx.query(insert);
      return (await ctx.one<T>(read))!;
    }, { rollback: true }).then((r) => r.data);

  test('a delivery is signed by the cook who is asking, on the demo day', async () => {
    const row = await inserted('app_kitchen', 3, 'insert into stock_delivery (ingredient_id, quantity) values (1, 10)',
      'select received_by, received_on::text as on from stock_delivery order by delivery_id desc limit 1');
    expect(row).toEqual({ received_by: 3, on: TODAY });
    for (const [column, value] of [['received_by', '4'], ['received_on', `'2020-01-01'`]]) {
      await expect(attempt('app_kitchen', 3, `insert into stock_delivery (ingredient_id, quantity, ${column}) values (1, 10, ${value})`), column)
        .rejects.toMatchObject({ code: '42501' });
    }
  });

  test('a message carries its real sender and time', async () => {
    const row = await inserted('app_client', 5, `insert into message (recipient_id, body) values (1, 'hello')`,
      'select sender_id, sent_at::date::text as on from message order by message_id desc limit 1');
    expect(row).toEqual({ sender_id: 5, on: TODAY });
    for (const [column, value] of [['sent_at', `'2020-01-01'`], ['sender_id', '6'], ['message_id', '999']]) {
      await expect(attempt('app_client', 5, `insert into message (recipient_id, body, ${column}) values (1, 'x', ${value})`), column)
        .rejects.toMatchObject({ code: '42501' });
    }
  });

  test('no role may write any other identity or time column', async () => {
    const open = await rows(db, `
      select r.role, c.t, c.col, p.priv
      from (values ('app_dietitian'), ('app_client'), ('app_kitchen'), ('app_reader')) r(role),
           (values ('message','sender_id'), ('message','sent_at'), ('stock_delivery','received_by'), ('stock_delivery','received_on'),
                   ('meal','created_by'), ('plan_entry','cooked_by'), ('visit','status'), ('visit','minutes')) c(t, col),
           (values ('insert'), ('update')) p(priv)
      where has_column_privilege(r.role, c.t, c.col, p.priv)`);
    // answering a visit request is the one write here that is meant to be allowed
    expect(open).toEqual([{ role: 'app_dietitian', t: 'visit', col: 'status', priv: 'update' }]);
    await expect(attempt('app_client', 5, `insert into weight_log values (5, app.today() - 1, 60)`)).rejects.toMatchObject({ code: '42501' });
  });

  test('identity is not locked for raw SQL, as the comment in 05_security.sql says', async () => {
    expect(await attempt('app_client', 5, `set local app.user_id = '6'`, 'select * from client where person_id = 6')).toBe(1);
  });
});
