import type { DbErrorShape, SqlStep } from '../contract.ts';

export class DbError extends Error implements DbErrorShape {
  code: string;
  hint?: string;
  constraint?: string;
  sql: SqlStep[];
  constructor(shape: { code: string; message: string; hint?: string; constraint?: string; sql?: SqlStep[] }) {
    super(shape.message);
    this.name = 'DbError';
    this.code = shape.code;
    if (shape.hint) this.hint = shape.hint;
    if (shape.constraint) this.constraint = shape.constraint;
    this.sql = shape.sql ?? [];
  }
  /** A plain object survives postMessage; a class instance loses its fields. */
  plain(): DbErrorShape {
    return { code: this.code, message: this.message, hint: this.hint, constraint: this.constraint, sql: this.sql };
  }
}

export function toDbError(e: unknown, sql: SqlStep[]): DbError {
  if (e instanceof DbError) return new DbError({ ...e.plain(), sql });
  const pg = e as { code?: string; message?: string; hint?: string; constraint?: string };
  return new DbError({ code: pg.code ?? 'XX000', message: pg.message ?? String(e), hint: pg.hint, constraint: pg.constraint, sql });
}
