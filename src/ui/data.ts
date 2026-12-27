import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { Actions, ActionName, Actor, Db, DbErrorShape, Result, Session } from '../contract.ts';
import { addTrace } from './trace.ts';

let loading: Promise<Db> | null = null;
const listeners = new Set<() => void>();
/** Refetch every mounted query (after a reset, or when the database says something changed). */
export const refreshAll = () => listeners.forEach((l) => l());

export function loadDb(): Promise<Db> {
  loading ??= (async () => {
    // The in-memory stand-in exists only under `npm run dev` with ?fake; the build drops this branch.
    const db =
      import.meta.env.DEV && new URLSearchParams(location.search).has('fake')
        ? (await import('./fake-db.ts')).db
        : (await import('../db/client.ts')).db;
    db.onChange(refreshAll);
    return db;
  })();
  return loading;
}

export const isDbError = (e: unknown): e is DbErrorShape => typeof e === 'object' && e !== null && 'code' in e && 'message' in e;
const asDbError = (e: unknown): DbErrorShape => (isDbError(e) ? e : { code: 'UI', message: e instanceof Error ? e.message : String(e), sql: [] });

const READS = new Set<ActionName>(['session', 'messages', 'week', 'dietitianToday', 'clients', 'mealList', 'ingredients', 'service', 'stock', 'freeTimes', 'myVisits', 'questions', 'breakTests', 'schemaMap', 'ask']);

async function call<A extends ActionName>(actor: Actor, action: A, args: Actions[A][0], silent = false): Promise<Result<Actions[A][1]>> {
  const db = await loadDb();
  const change = !READS.has(action);
  try {
    const result = await db.run(actor, action, args);
    if (!silent) addTrace({ action, change, sql: result.sql, ms: result.ms, ranAs: result.ranAs, error: null });
    return result;
  } catch (e) {
    const error = asDbError(e);
    if (!silent) addTrace({ action, change, sql: error.sql ?? [], ms: 0, ranAs: null, error });
    throw error;
  }
}

export const ActorContext = createContext<Actor>({ role: 'dietitian', personId: 0 });
export const useActor = () => useContext(ActorContext);
export const SessionContext = createContext<Session | null>(null);
/** Demo day and the people. Only rendered screens use it, so it is always there. */
export const useSession = () => useContext(SessionContext)!;

export interface Query<T> { data: T | undefined; error: DbErrorShape | null; loading: boolean; refreshing: boolean; refetch: () => void }

/** A read. Refetches after any change, keeps the old data on screen meanwhile, ignores late answers. */
export function useAction<A extends ActionName>(action: A, args: Actions[A][0], options: { skip?: boolean; silent?: boolean } = {}): Query<Actions[A][1]> {
  const actor = useActor();
  const key = JSON.stringify([actor, action, args]);
  const [state, setState] = useState<{ data?: Actions[A][1]; error: DbErrorShape | null; key: string }>({ error: null, key: '' });
  const [tick, setTick] = useState(0);
  const refetch = useCallback(() => setTick((t) => t + 1), []);
  const latest = useRef(0);

  useEffect(() => {
    listeners.add(refetch);
    return () => void listeners.delete(refetch);
  }, [refetch]);

  useEffect(() => {
    if (options.skip) return;
    const id = ++latest.current;
    call(actor, action, args, options.silent).then(
      (r) => id === latest.current && setState({ data: r.data, error: null, key }),
      (error: DbErrorShape) => id === latest.current && setState((s) => ({ data: s.data, error, key })),
    );
    // `key` stands for actor, action and args.
  }, [key, tick, options.skip]);

  return { data: state.data, error: state.error, loading: state.data === undefined && !state.error, refreshing: state.key !== key, refetch };
}

/** A change. run() resolves with the Result or rejects with a DbErrorShape. */
export function useWrite<A extends ActionName>(action: A) {
  const actor = useActor();
  const [busy, setBusy] = useState(false);
  const run = useCallback(
    async (args: Actions[A][0]) => {
      setBusy(true);
      try {
        return await call(actor, action, args);
      } finally {
        setBusy(false);
      }
    },
    [actor, action],
  );
  return { run, busy };
}
