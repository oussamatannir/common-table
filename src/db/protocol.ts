import type { ActionName, Actor, Boot, DbErrorShape, Result } from '../contract.ts';

export const STORE = 'common-table';
/** The IndexedDB database PGlite creates for idb://common-table. */
export const IDB_NAME = `/pglite/${STORE}`;

export type ToWorker =
  | { type: 'boot'; firstVisit: boolean }
  | { type: 'run'; id: number; actor: Actor; action: ActionName; args: unknown }
  | { type: 'close' };

export type FromWorker =
  | { type: 'boot'; boot: Boot }
  | { type: 'rebuild'; reason: string }
  | { type: 'result'; id: number; result: Result<unknown> }
  | { type: 'error'; id: number; error: DbErrorShape }
  | { type: 'change'; tables: string[] }
  | { type: 'closed' };
