// Shared by the tests: one seeded database per file, and cheap private copies of it.
import type { PGlite } from '@electric-sql/pglite';
import type { ActionName, Actions, Actor } from '../contract.ts';
import { runAction } from './actions.ts';
import { build, open } from './build.ts';

/** A Monday, so the demo day is Wednesday 2027-03-03 in every run. */
export const SEED_DATE = '2027-03-01';
export const TODAY = '2027-03-03';
export const MONDAY = '2027-03-01';

export const maya: Actor = { role: 'dietitian', personId: 1 };
export const karim: Actor = { role: 'dietitian', personId: 2 };
export const rami: Actor = { role: 'kitchen', personId: 3 };
export const lina: Actor = { role: 'client', personId: 5 };
export const nour: Actor = { role: 'client', personId: 6 };

export async function seeded() {
  const base = await open();
  await build(base, SEED_DATE);
  const image = await base.dumpDataDir('none');
  return { base, copy: () => open({ loadDataDir: image }) };
}

export const run = <A extends ActionName>(db: PGlite, actor: Actor, action: A, args: Actions[A][0]) =>
  runAction(db, actor, action, args);

export const data = async <A extends ActionName>(db: PGlite, actor: Actor, action: A, args: Actions[A][0]) =>
  (await runAction(db, actor, action, args)).data;

export const rows = async <T = Record<string, unknown>>(db: PGlite, sql: string, params: unknown[] = []) =>
  (await db.query<T>(sql, params)).rows;
