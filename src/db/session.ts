// One door to the database: every read and write runs in a transaction, as a role,
// for a person, and every statement is recorded so the screen can show it.
import type { PGlite, QueryOptions, Results, Transaction } from '@electric-sql/pglite';
import type { SqlStep } from '../contract.ts';
import { DbError, toDbError } from './errors.ts';

export type DbRole = 'app_dietitian' | 'app_client' | 'app_kitchen' | 'app_reader';

// Dates and times stay as written, numbers arrive as numbers.
const text = (value: string) => value;
const PARSERS: QueryOptions['parsers'] = { 20: Number, 1700: Number, 1082: text, 1114: text, 1184: text };

export interface Ctx {
  query<T = Record<string, unknown>>(sql: string, params?: unknown[], options?: QueryOptions): Promise<Results<T>>;
  rows<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>;
  one<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T | undefined>;
  /** The first row, or CT003 with this message when row level security or the status left nothing to change. */
  must<T = Record<string, unknown>>(message: string, sql: string, params?: unknown[]): Promise<T>;
}

function tidy(sql: string): string {
  const lines = sql.replace(/^\s*\n|\s+$/g, '').split('\n');
  const indent = Math.min(...lines.slice(1).filter((l) => l.trim()).map((l) => l.length - l.trimStart().length));
  return lines.map((l, i) => (!i ? l.trimStart() : Number.isFinite(indent) ? l.slice(indent) : l)).join('\n');
}

function context(tx: Transaction, steps: SqlStep[]): Ctx {
  const query: Ctx['query'] = async <T>(sql: string, params: unknown[] = [], options: QueryOptions = {}) => {
    const step: SqlStep = { sql: tidy(sql), params, rows: 0, ms: 0 };
    steps.push(step);
    const start = performance.now();
    try {
      const result = await tx.query<T>(sql, params, { parsers: PARSERS, ...options });
      step.rows = result.rows.length || result.affectedRows || 0;
      return result;
    } finally {
      step.ms = performance.now() - start;
    }
  };
  const rows: Ctx['rows'] = async <T>(sql: string, params?: unknown[]) => (await query<T>(sql, params)).rows;
  const one: Ctx['one'] = async <T>(sql: string, params?: unknown[]) => (await rows<T>(sql, params))[0];
  const must: Ctx['must'] = async <T>(message: string, sql: string, params?: unknown[]) => {
    const row = await one<T>(sql, params);
    if (row === undefined) throw new DbError({ code: 'CT003', message });
    return row;
  };
  return { query, rows, one, must };
}

export interface Session<T> { data: T; sql: SqlStep[]; ms: number; ranAs: DbRole }

export async function asRole<T>(
  db: PGlite,
  role: DbRole,
  personId: number,
  work: (ctx: Ctx) => Promise<T>,
  options: { readOnly?: boolean; rollback?: boolean; setup?: (ctx: Ctx) => Promise<void> } = {},
): Promise<Session<T>> {
  const steps: SqlStep[] = [];
  const note = (sql: string) => steps.push({ sql, params: [], rows: 0, ms: 0 });
  const start = performance.now();
  try {
    let data!: T;
    await db.transaction(async (tx) => {
      const ctx = context(tx, steps);
      note('begin');
      if (options.readOnly) await ctx.query('set transaction read only');
      if (options.setup) await options.setup(ctx);
      // identity first: once the role is taken it may no longer call set_config
      await ctx.query(`select set_config('app.user_id', $1, true)`, [String(Math.trunc(Number(personId)) || 0)]);
      await ctx.query(`set local role ${role}`); // from a fixed list, never from input
      data = await work(ctx);
      if (options.rollback) {
        note('rollback');
        await tx.rollback();
      }
    });
    if (!options.rollback) note('commit');
    return { data, sql: steps, ms: performance.now() - start, ranAs: role };
  } catch (e) {
    note('rollback');
    throw toDbError(e, steps);
  }
}
