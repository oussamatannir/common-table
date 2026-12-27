// Every action in the contract, as SQL. No worker or browser code here, so tests run it in Node.
// Permissions are not checked in TypeScript: the database refuses what a role may not do.
import type { PGlite } from '@electric-sql/pglite';
import type {
  ActionName, Actions, Actor, BreakResult, ClientCard, ClientSummary, DietitianToday, Day, Ingredient, MealDetail,
  Message, PlanEntry, Result, Role, Session, StockLine, Ticket, Visit, WeekView, WeightPoint,
} from '../contract.ts';
import * as database from './database.ts';
import { DbError, toDbError } from './errors.ts';
import { asRole, type Ctx, type DbRole } from './session.ts';

const DB_ROLE: Record<Role, DbRole> = { dietitian: 'app_dietitian', client: 'app_client', kitchen: 'app_kitchen' };

/** Actions that can change data, so the worker knows when to flush to disk. */
export const WRITES: ReadonlySet<ActionName> = new Set<ActionName>([
  'nextDay', 'sendMessage', 'setNote', 'placeMeal', 'removeEntry', 'fillGaps', 'answerVisit', 'saveMeal',
  'advanceTicket', 'receiveDelivery', 'skipEntry', 'logWeight', 'requestVisit',
]);

const MEAL_FACTS = `f.meal_id as "mealId", f.slug, f.name, f.description, f.slots, f.kcal, f.protein_g::float8 as "proteinG",
  f.carbs_g::float8 as "carbsG", f.fat_g::float8 as "fatG", f.cost::float8 as cost, f.allergens, f.portions_left as "portionsLeft"`;
const ENTRY = `entry_id as "entryId", client_id as "clientId", day, slot, status, note,
  meal_id as "mealId", slug, meal_name as "mealName", kcal`;
const CLIENT = `client_id as "clientId", name, age, height_cm as "heightCm", target_kcal as "targetKcal", allergies,
  dietitian_id as "dietitianId", dietitian_name as "dietitianName", ends_on as "endsOn"`;
const VISIT = `visit_id as "visitId", client_id as "clientId", client_name as "clientName", starts_at as "startsAt",
  minutes, status, note`;
const TICKET = `entry_id as "entryId", day, slot, status, client_name as "clientName", allergies, meal_id as "mealId",
  slug, meal_name as "mealName", note, recipe, short`;

type Handler<A extends ActionName> = (ctx: Ctx, args: Actions[A][0]) => Promise<Actions[A][1]>;
type Handlers = { [A in ActionName]: Handler<A> };

const entry = (ctx: Ctx, id: number) =>
  ctx.must<PlanEntry>('That plan entry is not available', `select ${ENTRY} from plan_detail where entry_id = $1`, [id]);
const visit = (ctx: Ctx, id: number) =>
  ctx.must<Visit>('That visit is not available', `select ${VISIT} from visit_detail where visit_id = $1`, [id]);
const ticket = (ctx: Ctx, id: number) =>
  ctx.must<Ticket>('That ticket is not available', `select ${TICKET} from kitchen_ticket where entry_id = $1`, [id]);

const session: Handler<'session'> = async (ctx) => {
  const day = await ctx.one<{ today: Day; weekStart: Day }>('select app.today() as today, app.week_start(app.today()) as "weekStart"');
  const people = await ctx.rows<Session['people'][number]>(`
    select person_id as "personId", name, role from seat
    order by case role when 'dietitian' then 1 when 'kitchen' then 2 else 3 end, person_id`);
  return { ...day!, people };
};

const messages = (ctx: Ctx, withPerson: number) =>
  ctx.rows<Message>(`
    select m.message_id as "messageId", m.sender_id = app.uid() as mine, p.full_name as "senderName", m.body,
           to_char(m.sent_at, 'YYYY-MM-DD"T"HH24:MI') as "sentAt"
    from message m join person p on p.person_id = m.sender_id
    where $1 in (m.sender_id, m.recipient_id)
    order by m.sent_at, m.message_id`, [withPerson]);

const weights = (ctx: Ctx, clientId: number) =>
  ctx.rows<WeightPoint>('select day, kg::float8 as kg from weight_log where client_id = $1 order by day', [clientId]);

const stock = (ctx: Ctx) =>
  ctx.rows<StockLine>(`
    select ingredient_id as "ingredientId", name, unit, stock::float8 as stock, reserved::float8 as reserved,
           to_buy::float8 as "toBuy", reorder_at::float8 as "reorderAt", price_per_100::float8 as "pricePer100"
    from stock_line order by name`);

const mealList = (ctx: Ctx, mealId: number | null = null) =>
  ctx.rows<MealDetail>(`
    select ${MEAL_FACTS}, f.mine, f.recipe from recipe_book f
    where $1::int is null or f.meal_id = $1
    order by f.name`, [mealId]);

const handlers: Handlers = {
  session,

  nextDay: async (ctx, args) => {
    await ctx.query('select app.close_day()');
    return session(ctx, args);
  },

  messages: (ctx, { withPerson }) => messages(ctx, withPerson),

  sendMessage: async (ctx, { to, body }) => {
    await ctx.query('insert into message (recipient_id, body) values ($1, btrim($2))', [to, body]);
    return messages(ctx, to);
  },

  week: async (ctx, { clientId, weekStart }): Promise<WeekView> => {
    const client = await ctx.must<ClientCard>('That client is not yours to see', `select ${CLIENT} from client_card where client_id = $1`, [clientId]);
    const today = (await ctx.one<{ today: Day }>('select app.today() as today'))!.today;
    const entries = await ctx.rows<PlanEntry>(`
      select ${ENTRY} from plan_detail
      where client_id = $1 and day between $2::date and $2::date + 6
      order by day, slot`, [clientId, weekStart]);
    const points = await weights(ctx, clientId);
    const nextVisit = await ctx.one<Visit>(`
      select ${VISIT} from visit_detail
      where client_id = $1 and status <> 'declined' and starts_at >= app.today()::text
      order by starts_at limit 1`, [clientId]);
    const meals = await ctx.rows<WeekView['meals'][number]>(`
      select ${MEAL_FACTS},
             array(select a from unnest(f.allergens) as a where a = any ($1::text[]) order by a) as "blockedBy"
      from meal_facts f where f.active order by f.name`, [client.allergies]);
    return { client, weekStart, today, entries, weights: points, nextVisit: nextVisit ?? null, meals };
  },

  setNote: async (ctx, { entryId, note }) => {
    await ctx.must('The note can only change while the meal is still planned',
      `update plan_entry set note = nullif(btrim($2), '') where entry_id = $1 and status = 'planned' returning entry_id`, [entryId, note]);
    return entry(ctx, entryId);
  },

  dietitianToday: async (ctx): Promise<DietitianToday> => {
    const today = (await ctx.one<{ today: Day }>('select app.today() as today'))!.today;
    const visits = await ctx.rows<Visit>(`
      select ${VISIT} from visit_detail
      where status = 'accepted' and starts_at like app.today()::text || '%'
      order by starts_at`);
    const requests = await ctx.rows<Visit>(`select ${VISIT} from visit_detail where status = 'requested' order by starts_at`);
    const attention = await ctx.rows<DietitianToday['attention'][number]>(`
      select client_id as "clientId", client_name as "clientName", kind, detail from client_attention
      order by array_position(array['weight_up', 'ending', 'gaps', 'no_visit'], kind), client_name`);
    return { today, visits, requests, attention };
  },

  clients: (ctx) =>
    ctx.rows<ClientSummary>(`
      select ${CLIENT}, filled, slots, latest_kg::float8 as "latestKg", change_kg::float8 as "changeKg", next_visit as "nextVisit"
      from client_overview order by name`),

  placeMeal: async (ctx, { clientId, day, slot, mealId }) => {
    const existing = await ctx.one<{ entry_id: number }>(
      'select entry_id from plan_entry where client_id = $1 and day = $2 and slot = $3', [clientId, day, slot]);
    const row = existing
      ? await ctx.must<{ entry_id: number }>('That meal can no longer be changed', `
          update plan_entry set meal_id = $2, status = 'planned', note = case when meal_id = $2 then note end
          where entry_id = $1 returning entry_id`, [existing.entry_id, mealId])
      : await ctx.must<{ entry_id: number }>('Only the dietitian can add a meal', `
          insert into plan_entry (client_id, day, slot, meal_id) values ($1, $2, $3, $4)
          returning entry_id`, [clientId, day, slot, mealId]);
    return entry(ctx, row.entry_id);
  },

  removeEntry: async (ctx, { entryId }) => {
    await ctx.must('Only a meal that has not been cooked can be removed',
      'delete from plan_entry where entry_id = $1 returning entry_id', [entryId]);
    return null;
  },

  fillGaps: async (ctx, { clientId, weekStart }) => {
    await ctx.must('That client is not yours to plan for', 'select client_id from client_card where client_id = $1', [clientId]);
    const added = await ctx.rows<{ entry_id: number }>('select entry_id from app.fill_gaps($1, $2)', [clientId, weekStart]);
    return ctx.rows<PlanEntry>(`select ${ENTRY} from plan_detail where entry_id = any ($1::int[]) order by day, slot`,
      [added.map((a) => a.entry_id)]);
  },

  answerVisit: async (ctx, { visitId, accept }) => {
    await ctx.must('That request has already been answered',
      `update visit set status = $2 where visit_id = $1 and status = 'requested' returning visit_id`,
      [visitId, accept ? 'accepted' : 'declined']);
    return visit(ctx, visitId);
  },

  mealList: (ctx) => mealList(ctx),

  ingredients: (ctx) =>
    ctx.rows<Ingredient>(`
      select ingredient_id as "ingredientId", name, unit, kcal_per_100::float8 as "kcalPer100",
             protein_per_100::float8 as "proteinPer100", carbs_per_100::float8 as "carbsPer100",
             fat_per_100::float8 as "fatPer100", price_per_100::float8 as "pricePer100", allergens
      from ingredient_card order by name`),

  saveMeal: async (ctx, { mealId, name, description, slots, recipe }) => {
    if (!slots.length || !recipe.length) {
      throw new DbError({ code: 'CT003', message: 'A meal needs at least one time of day and one ingredient' });
    }
    let id = mealId;
    if (id === null) {
      id = (await ctx.must<{ meal_id: number }>('Only the dietitian can write meals', `
        insert into meal (slug, name, description)
        values (coalesce(nullif(btrim(regexp_replace(lower($1), '[^a-z0-9]+', '-', 'g'), '-'), ''), 'meal'),
                btrim($1), btrim($2))
        returning meal_id`, [name, description])).meal_id;
    } else {
      await ctx.must('You can only change meals you wrote',
        'update meal set name = btrim($2), description = btrim($3) where meal_id = $1 returning meal_id', [id, name, description]);
      await ctx.query('delete from meal_slot where meal_id = $1', [id]);
      await ctx.query('delete from meal_ingredient where meal_id = $1', [id]);
    }
    await ctx.query('insert into meal_slot (meal_id, slot) select $1, unnest($2::text[])::meal_time', [id, slots]);
    await ctx.query(`
      insert into meal_ingredient (meal_id, ingredient_id, quantity)
      select $1, r."ingredientId", r.quantity
      from jsonb_to_recordset($2::jsonb) as r ("ingredientId" int, quantity numeric)`, [id, JSON.stringify(recipe)]);
    return (await mealList(ctx, id))[0]!;
  },

  service: (ctx, { day }) =>
    ctx.rows<Ticket>(`select ${TICKET} from kitchen_ticket where day = $1 order by slot, client_name`, [day]),

  advanceTicket: async (ctx, { entryId, to }) => {
    await ticket(ctx, entryId); // only the kitchen can read tickets, so this stops everyone else first
    await ctx.must("That ticket is not in today's service", `
      update plan_entry set status = $2
      where entry_id = $1 and day = app.today() and status <> $2::ticket_status
      returning entry_id`, [entryId, to]);
    return ticket(ctx, entryId);
  },

  stock: (ctx) => stock(ctx),

  receiveDelivery: async (ctx, { lines }) => {
    await ctx.query(`
      with arrived as (
        select "ingredientId" as ingredient_id, sum(quantity) as quantity
        from jsonb_to_recordset($1::jsonb) as r ("ingredientId" int, quantity numeric)
        group by 1
      ),
      added as (
        update ingredient i set stock = i.stock + a.quantity
        from arrived a where i.ingredient_id = a.ingredient_id
        returning i.ingredient_id, a.quantity
      )
      insert into stock_delivery (ingredient_id, quantity)
      select ingredient_id, quantity from added`, [JSON.stringify(lines)]);
    return stock(ctx);
  },

  skipEntry: async (ctx, { entryId }) => {
    await ctx.must('Only a meal that is still planned can be skipped', `
      update plan_entry set status = 'skipped'
      where entry_id = $1 and status = 'planned' and day >= app.today()
      returning entry_id`, [entryId]);
    return entry(ctx, entryId);
  },

  logWeight: async (ctx, { kg }) => {
    await ctx.query(`
      insert into weight_log (client_id, day, kg) values (app.uid(), app.today(), $1)
      on conflict (client_id, day) do update set kg = excluded.kg`, [kg]);
    const me = await ctx.one<{ id: number }>('select app.uid() as id');
    return weights(ctx, me!.id);
  },

  freeTimes: async (ctx, { day }) =>
    (await ctx.rows<{ t: string }>('select t from app.free_times($1) as t', [day])).map((r) => r.t),

  requestVisit: async (ctx, { startsAt, note }) => {
    const row = await ctx.must<{ visit_id: number }>('Only a client can ask for a visit', `
      insert into visit (client_id, dietitian_id, starts_at, note)
      values (app.uid(), app.my_dietitian(), $1, nullif(btrim($2), ''))
      returning visit_id`, [startsAt, note]);
    return visit(ctx, row.visit_id);
  },

  myVisits: (ctx) => ctx.rows<Visit>(`select ${VISIT} from visit_detail order by starts_at`),

  questions: async () => database.QUESTIONS,
  ask: (ctx, { sql }) => database.ask(ctx, sql),
  breakTests: (ctx) => database.breakTests(ctx),
  schemaMap: (ctx) => database.schemaMap(ctx),
  tryBreak: async () => { throw new Error('handled by tryBreak'); },
};

async function tryBreak(db: PGlite, id: string): Promise<Result<BreakResult>> {
  let attempt: ReturnType<typeof database.findAttempt>;
  try {
    attempt = database.findAttempt(id);
  } catch (e) {
    throw toDbError(e, []);
  }
  // Setup and the statement text are prepared as the owner; the attempt itself runs as the role.
  let statement = '';
  try {
    const run = await asRole(db, attempt.role, attempt.personId, async (ctx) => {
      const result = await ctx.query(statement);
      const wasRead = /^\s*select/i.test(statement);
      return database.notStopped(wasRead ? result.rows.length : result.affectedRows ?? 0, wasRead);
    }, {
      rollback: true,
      setup: async (ctx) => {
        await attempt.setup?.(ctx);
        statement = await attempt.sql(ctx);
      },
    });
    return run;
  } catch (e) {
    if (!statement) throw e; // the preparation failed, which is a bug and not a rule doing its job
    const error = e as DbError;
    return { data: database.stoppedBy(error), sql: error.sql, ms: error.sql.reduce((t, s) => t + s.ms, 0), ranAs: attempt.role };
  }
}

export async function runAction<A extends ActionName>(db: PGlite, actor: Actor, action: A, args: Actions[A][0]): Promise<Result<Actions[A][1]>> {
  // own names only, so 'constructor' and friends are not taken for a seat or an action
  const handler = (Object.hasOwn(handlers, action) ? handlers[action] : undefined) as Handler<A> | undefined;
  const actorRole = actor && Object.hasOwn(DB_ROLE, actor.role) ? DB_ROLE[actor.role] : undefined;
  if (!handler || !actorRole) throw toDbError(new DbError({ code: '42501', message: 'Unknown action or role' }), []);

  if (action === 'tryBreak') {
    return (await tryBreak(db, (args as Actions['tryBreak'][0]).id)) as Result<Actions[A][1]>;
  }
  // The database section is the same for every seat and runs as the reader.
  const reader = action === 'ask' || action === 'questions' || action === 'breakTests' || action === 'schemaMap';
  return asRole(db, reader ? 'app_reader' : actorRole, actor.personId, (ctx) => handler(ctx, args), {
    readOnly: action === 'ask',
    rollback: action === 'ask',
  });
}
