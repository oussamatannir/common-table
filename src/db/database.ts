// The "Database" screens: the question box, the schema map and "Try to break it".
import type { BreakResult, BreakTest, Question, SchemaMap, SchemaTable, Table } from '../contract.ts';
import questionsSql from './sql/questions.sql?raw';
import { DbError } from './errors.ts';
import type { Ctx, DbRole } from './session.ts';

export const QUESTIONS: Question[] = questionsSql
  .split(/^-- id: /m)
  .slice(1)
  .map((block) => {
    const [id = '', question = '', ...sql] = block.split('\n');
    return { id: id.trim(), question: question.replace('-- question: ', '').trim(), sql: sql.join('\n').trim() };
  });

export const ROW_CAP = 200;

/**
 * Runs inside a read-only transaction as app_reader, which may only select and may not
 * call set_config. Wrapping the text in a subquery means only a query can be written
 * there (RESET ROLE, SET, COMMIT and DML are syntax errors), and the extended protocol
 * refuses a second statement.
 */
export async function ask(ctx: Ctx, sql: string): Promise<Table> {
  const body = String(sql).trim().replace(/;\s*$/, '');
  if (!body) throw new DbError({ code: '42601', message: 'Write a query first' });
  const result = await ctx.query<unknown[]>(`select * from (\n${body}\n) as answer limit ${ROW_CAP}`, [], { rowMode: 'array' });
  return { columns: result.fields.map((f) => f.name), rows: result.rows as unknown as unknown[][] };
}

interface Attempt {
  id: string;
  title: string;
  attempt: string;
  expectCode: string;
  role: DbRole;
  personId: number;
  sql: (ctx: Ctx) => Promise<string>;
  /** Run before taking the role, then rolled back with everything else. */
  setup?: (ctx: Ctx) => Promise<void>;
  rule: (ctx: Ctx) => Promise<string>;
}

const MAYA = 1;
const RAMI = 3;
const LINA = 5;

const value = async <T = string>(ctx: Ctx, sql: string, params: unknown[] = []) => (await ctx.one<{ v: T }>(sql, params))!.v;

// The rules are read from the catalog, so the screen shows what the database really holds.
const constraint = (name: string) => (ctx: Ctx) =>
  value(ctx, `select format(E'constraint %s on %s\n%s', conname, conrelid::regclass, pg_get_constraintdef(oid)) as v
              from pg_constraint where conname = $1`, [name]);
const source = (fn: string) => (ctx: Ctx) => value(ctx, `select pg_get_functiondef($1::regprocedure) as v`, [`${fn}()`]);
const policies = (table: string, role: DbRole) => (ctx: Ctx) =>
  value(ctx, `select string_agg(format(E'policy %s on %s, for %s to %s\n  using %s', policyname, tablename, lower(cmd), $2::text,
                     qual), E'\n\n' order by policyname) as v
              from pg_policies where tablename = $1 and cmd = 'SELECT' and $2::text = any (roles::text[])`, [table, role]);

const ATTEMPTS: Attempt[] = [
  {
    id: 'allergen',
    title: 'Serve a nut to someone with a nut allergy',
    attempt: 'As the dietitian, put walnut pesto pasta on Lina\'s plan. She is allergic to tree nuts.',
    expectCode: 'CT001',
    role: 'app_dietitian',
    personId: MAYA,
    setup: async (ctx) => {
      await ctx.query(`delete from plan_entry where client_id = ${LINA} and day = app.today() + 1 and slot = 'dinner'`);
    },
    sql: async () => `insert into plan_entry (client_id, day, slot, meal_id)
select ${LINA}, app.today() + 1, 'dinner', meal_id from meal where slug = 'walnut-pesto-pasta'`,
    rule: source('app.refuse_allergen'),
  },
  {
    id: 'peek-weights',
    title: 'Read another client\'s weight',
    attempt: 'As Lina, ask for the weigh-ins of another client.',
    expectCode: '',
    role: 'app_client',
    personId: LINA,
    sql: async () => `select * from weight_log where client_id <> ${LINA}`,
    rule: policies('weight_log', 'app_client'),
  },
  {
    id: 'kitchen-weights',
    title: 'Let the kitchen see weights',
    attempt: 'As the cook, read the weight log.',
    expectCode: '42501',
    role: 'app_kitchen',
    personId: RAMI,
    sql: async () => 'select * from weight_log',
    rule: (ctx) =>
      value(ctx, `select format(E'app_kitchen may select from: %s.\nweight_log is not on the list.',
                         string_agg(c.relname, ', ' order by c.relname)) as v
                  from pg_class c join pg_namespace n on n.oid = c.relnamespace
                  where n.nspname = 'public' and c.relkind in ('r', 'v')
                    and has_table_privilege('app_kitchen', c.oid, 'select')`),
  },
  {
    id: 'negative-stock',
    title: 'Use more salmon than there is',
    attempt: 'As the cook, take a kilo more salmon out of stock than the fridge holds.',
    expectCode: '23514',
    role: 'app_kitchen',
    personId: RAMI,
    sql: async () => `update ingredient set stock = stock - (stock + 1000)
where ingredient_id = (select ingredient_id from ingredient where name = 'Salmon fillet')`,
    rule: constraint('ingredient_stock_not_negative'),
  },
  {
    id: 'double-booking',
    title: 'Book a time that is already taken',
    attempt: 'As Lina, ask for a visit while her dietitian is seeing someone else.',
    expectCode: '23P01',
    role: 'app_client',
    personId: LINA,
    // if the demo has moved past every booking, make one first
    setup: async (ctx) => {
      await ctx.query(`insert into visit (client_id, dietitian_id, starts_at, status)
select 7, ${MAYA}, app.week_start(app.today()) + 14 + time '10:00', 'accepted'
where not exists (select 1 from visit where dietitian_id = ${MAYA} and client_id <> ${LINA}
                  and status <> 'declined' and starts_at >= app.today() + 1)`);
    },
    sql: async (ctx) => {
      const taken = await value(ctx, `select to_char(coalesce(
  (select min(starts_at) from visit
    where dietitian_id = ${MAYA} and client_id <> ${LINA} and status <> 'declined' and starts_at >= app.today() + 1),
  app.week_start(app.today()) + 14 + time '10:00'), 'YYYY-MM-DD HH24:MI') as v`);
      return `insert into visit (client_id, dietitian_id, starts_at)
values (${LINA}, ${MAYA}, '${taken}')`;
    },
    rule: constraint('visit_no_double_booking'),
  },
  {
    id: 'served-uncooked',
    title: 'Serve a meal nobody cooked',
    attempt: 'As the cook, mark a ticket as served while it is still only planned.',
    expectCode: 'CT003',
    role: 'app_kitchen',
    personId: RAMI,
    setup: async (ctx) => {
      await ctx.query(`insert into plan_entry (client_id, day, slot, meal_id)
select ${LINA}, app.today(), s.slot, m.meal_id
from (select unnest(enum_range(null::meal_time)) as slot) s, meal m
where m.slug = 'shakshuka'
  and not exists (select 1 from plan_entry where day = app.today() and status = 'planned')
  and not exists (select 1 from plan_entry e where e.client_id = ${LINA} and e.day = app.today() and e.slot = s.slot)
limit 1`);
    },
    sql: async () => `update plan_entry set status = 'served'
where entry_id = (select min(entry_id) from plan_entry where day = app.today() and status = 'planned')`,
    rule: source('app.ticket_moves_forward'),
  },
  {
    id: 'negative-amount',
    title: 'Cook with minus fifty grams',
    attempt: 'As the dietitian, add an ingredient to a recipe with a negative amount.',
    expectCode: '23514',
    role: 'app_dietitian',
    personId: MAYA,
    sql: async () => `insert into meal_ingredient (meal_id, ingredient_id, quantity)
select m.meal_id, i.ingredient_id, -50
from meal m, ingredient i
where m.slug = 'lemon-chicken' and i.name = 'Honey'`,
    rule: constraint('meal_ingredient_quantity_positive'),
  },
  {
    id: 'delete-meal',
    title: 'Delete a meal that is on a plan',
    attempt: 'As the dietitian, delete a dish that people are due to eat.',
    expectCode: '23001',
    role: 'app_dietitian',
    personId: MAYA,
    sql: async () => `delete from meal where slug = 'lemon-chicken'`,
    rule: constraint('plan_entry_meal_id_fkey'),
  },
];

export async function breakTests(ctx: Ctx): Promise<BreakTest[]> {
  const out: BreakTest[] = [];
  for (const a of ATTEMPTS) {
    out.push({ id: a.id, title: a.title, attempt: a.attempt, expectCode: a.expectCode, sql: await a.sql(ctx), rule: await a.rule(ctx) });
  }
  return out;
}

export function findAttempt(id: string): Attempt {
  const found = ATTEMPTS.find((a) => a.id === id);
  if (!found) throw new DbError({ code: 'CT003', message: 'There is no such test' });
  return found;
}

export function stoppedBy(e: DbError): BreakResult {
  return { stopped: true, code: e.code, message: e.message, hint: e.hint ?? null, rowsAffected: 0 };
}

export function notStopped(rows: number, wasRead: boolean): BreakResult {
  if (wasRead && rows === 0) {
    return { stopped: true, code: null, message: '0 rows. No error: row level security hides other people\'s rows.', hint: null, rowsAffected: 0 };
  }
  return { stopped: false, code: null, message: `The statement ran and touched ${rows} rows (then it was rolled back).`, hint: null, rowsAffected: rows };
}

export async function schemaMap(ctx: Ctx): Promise<SchemaMap> {
  const tables = await ctx.rows<{ name: string; comment: string }>(`
    select c.relname as name, coalesce(obj_description(c.oid), '') as comment
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r'
    order by c.oid`);
  const columns = await ctx.rows<SchemaTable['columns'][number] & { table: string }>(`
    select c.relname as table, a.attname as name, format_type(a.atttypid, a.atttypmod) as type, not a.attnotnull as nullable,
           case when exists (select 1 from pg_constraint k where k.conrelid = c.oid and k.contype = 'p' and a.attnum = any (k.conkey)) then 'primary'
                when exists (select 1 from pg_constraint k where k.conrelid = c.oid and k.contype = 'f' and a.attnum = any (k.conkey)) then 'foreign'
           end as key
    from pg_attribute a
    join pg_class c on c.oid = a.attrelid
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r' and a.attnum > 0 and not a.attisdropped
    order by c.oid, a.attnum`);
  const rules = await ctx.rows<SchemaTable['rules'][number] & { table: string }>(`
    select c.relname as table, k.conname as name, pg_get_constraintdef(k.oid) as definition,
           case k.contype when 'p' then 'primary key' when 'f' then 'foreign key' when 'c' then 'check'
                          when 'u' then 'unique' else 'exclusion' end as kind
    from pg_constraint k
    join pg_class c on c.oid = k.conrelid
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and k.contype in ('p', 'f', 'c', 'u', 'x')
    union all
    select c.relname, t.tgname, pg_get_triggerdef(t.oid), 'trigger'
    from pg_trigger t
    join pg_class c on c.oid = t.tgrelid
    where not t.tgisinternal and t.tgname <> 'changed'
    union all
    select p.tablename, p.policyname || ' (' || array_to_string(p.roles, ', ') || ')',
           lower(p.cmd) || coalesce(' using ' || p.qual, '') || coalesce(' with check ' || p.with_check, ''), 'policy'
    from pg_policies p
    order by 1, 4, 2`);
  const links = await ctx.rows<SchemaMap['links'][number]>(`
    select k.conrelid::regclass::text as from, k.confrelid::regclass::text as to,
           (select string_agg(a.attname, ', ') from pg_attribute a
             where a.attrelid = k.conrelid and a.attnum = any (k.conkey)) as column
    from pg_constraint k
    join pg_namespace n on n.oid = k.connamespace
    where k.contype = 'f' and n.nspname = 'public'
    order by 1, 2`);
  // names come from the catalog query above, not from anyone's input
  const counts = await ctx.rows<{ name: string; rows: number }>(
    tables.map((t) => `select '${t.name}' as name, count(*)::int as rows from "${t.name}"`).join('\nunion all\n'),
  );
  return {
    tables: tables.map((t) => ({
      ...t,
      rows: counts.find((c) => c.name === t.name)?.rows ?? 0,
      columns: columns.filter((c) => c.table === t.name).map(({ table: _, ...c }) => c),
      rules: rules.filter((r) => r.table === t.name).map(({ table: _, ...r }) => r),
    })),
    links,
  };
}
