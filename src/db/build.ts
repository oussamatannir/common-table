import { PGlite, type PGliteOptions } from '@electric-sql/pglite';
import { btree_gist } from '@electric-sql/pglite/contrib/btree_gist';
import schema from './sql/01_schema.sql?raw';
import functions from './sql/02_functions.sql?raw';
import views from './sql/03_views.sql?raw';
import rules from './sql/04_rules.sql?raw';
import security from './sql/05_security.sql?raw';
import ingredients from './sql/06_ingredients.sql?raw';
import people from './sql/07_people.sql?raw';
import meals from './sql/08_meals.sql?raw';
import week from './sql/09_week.sql?raw';

const STRUCTURE = [schema, functions, views, rules, security];
const DEMO = [ingredients, people, meals, week];

/** A saved database built from different SQL is rebuilt, so the version is a hash of the SQL itself. */
export const VERSION = hash([...STRUCTURE, ...DEMO].join('\n'));

function hash(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(16);
}

export async function open(options: PGliteOptions = {}): Promise<PGlite> {
  const db = await PGlite.create({ ...options, extensions: { btree_gist } });
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  if (zone) await db.query(`select set_config('timezone', $1, false)`, [zone]).catch(() => {});
  return db;
}

export async function state(db: PGlite): Promise<'current' | 'empty' | 'outdated'> {
  const found = await db.query<{ t: string | null }>(`select to_regclass('app.meta')::text as t`);
  if (!found.rows[0]?.t) return 'empty';
  const meta = await db.query<{ version: string }>('select version from app.meta');
  return meta.rows[0]?.version === VERSION ? 'current' : 'outdated';
}

export function localDate(now = new Date()): string {
  const two = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
}

/** Everything in one transaction: an interrupted first visit leaves an empty database, never half of one. */
export async function build(db: PGlite, today = localDate(), onStep: (step: 'schema' | 'people') => void = () => {}): Promise<void> {
  await db.transaction(async (tx) => {
    onStep('schema');
    for (const sql of STRUCTURE) await tx.exec(sql);
    onStep('people');
    await tx.query(`select set_config('app.seed_date', $1, true)`, [today]);
    for (const sql of DEMO) await tx.exec(sql);
    await tx.exec('create table app.meta (version text not null)');
    await tx.query('insert into app.meta values ($1)', [VERSION]);
  });
}
