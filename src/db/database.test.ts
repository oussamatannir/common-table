import type { PGlite } from '@electric-sql/pglite';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { data, lina, rami, rows, run, seeded } from './testing.ts';

let db: PGlite;
beforeAll(async () => { db = (await seeded()).base; }, 60000);
afterAll(() => db.close());

const ask = (sql: string) => run(db, rami, 'ask', { sql });
const snapshot = () => rows(db, `select (select count(*) from plan_entry) a, (select count(*) from message) b,
  (select sum(stock) from ingredient) c, (select today from clock) d, current_user u`);

describe('question box', () => {
  test('every prepared question runs and finds something', async () => {
    const questions = await data(db, lina, 'questions', {});
    expect(questions).toHaveLength(14);
    for (const q of questions) expect((await data(db, lina, 'ask', { sql: q.sql })).rows.length, q.id).toBeGreaterThan(0);
  });

  test('returns columns and rows, capped at 200', async () => {
    expect((await ask('select 1 as a, 2 as a;')).data).toEqual({ columns: ['a', 'a'], rows: [[1, 2]] });
    expect((await ask('select * from generate_series(1, 5000) -- many')).data.rows).toHaveLength(200);
    expect((await ask('with x as (select current_user u) select u from x')).data.rows).toEqual([['app_reader']]);
  });

  test.each([
    'reset role',
    'set role postgres',
    'set local role app_kitchen',
    "set local app.user_id = '6'",
    'commit',
    'rollback',
    'select 1; reset role',
    'select 1) as a; reset role; select (1',
    'select 1) as a; commit; select * from message; --',
    "select set_config('role', 'postgres', true)",
    "select set_config('role', 'postgres', true), query_to_xml('select body from message', true, true, '')",
    "select query_to_xml('select set_config(''role'', ''postgres'', true)', true, true, '')",
    "with x as (update pg_settings set setting = 'postgres' where name = 'role' returning *) select * from x",
    "update pg_settings set setting = 'postgres' where name = 'role'",
    'delete from plan_entry',
    'insert into allergen (name) values (1)',
    'with d as (delete from message returning *) select * from d',
    'select * from plan_entry for update',
    'select body from message',
    'select app.close_day()',
    "select nextval('person_person_id_seq')",
    'drop table clock',
  ])('refuses %s', async (sql) => {
    const before = await snapshot();
    await expect(ask(sql)).rejects.toMatchObject({ code: expect.any(String) });
    expect(await snapshot()).toEqual(before);
  });
});

describe('try to break it', () => {
  test('every attempt is stopped by the rule it names, and leaves no trace', async () => {
    const tests = await data(db, rami, 'breakTests', {});
    expect(tests).toHaveLength(8);
    for (const t of tests) {
      expect(t.rule, t.id).not.toBe('');
      const before = await snapshot();
      const result = await data(db, rami, 'tryBreak', { id: t.id });
      expect(result, t.id).toMatchObject({ stopped: true, code: t.expectCode || null, rowsAffected: 0 });
      expect(await snapshot(), t.id).toEqual(before);
    }
  });

  test('still stopped after the demo has moved on', async () => {
    for (let i = 0; i < 12; i++) await run(db, rami, 'nextDay', {});
    for (const t of await data(db, rami, 'breakTests', {})) {
      expect(await data(db, rami, 'tryBreak', { id: t.id }), t.id).toMatchObject({ stopped: true, code: t.expectCode || null });
    }
  });
});

describe('schema map', () => {
  test('is read from the catalog', async () => {
    const map = await data(db, lina, 'schemaMap', {});
    expect(map.tables).toHaveLength(17);
    expect(map.tables.every((t) => t.comment)).toBe(true);
    const plan = map.tables.find((t) => t.name === 'plan_entry')!;
    expect(plan.rows).toBeGreaterThan(200);
    expect(plan.columns.find((c) => c.name === 'entry_id')!.key).toBe('primary');
    expect(new Set(plan.rules.map((r) => r.kind))).toEqual(new Set(['primary key', 'foreign key', 'check', 'unique', 'trigger', 'policy']));
    expect(map.links).toContainEqual({ from: 'plan_entry', to: 'meal', column: 'meal_id' });
  });
});
