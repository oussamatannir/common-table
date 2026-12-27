// The interface's side of the database: starts the worker, makes sure only one tab
// owns the saved data, and recovers when something goes wrong.
import type { ActionName, Actions, Actor, Boot, Db, Result } from '../contract.ts';
import { DbError } from './errors.ts';
import { IDB_NAME, type FromWorker, type ToWorker } from './protocol.ts';

const LOCK = 'common-table-owner';
/** PostgreSQL cannot interrupt itself in the browser (statement_timeout never fires), so we do it from outside. */
const ASK_LIMIT_MS = 3000;
const ALL_TABLES = ['clock', 'plan_entry', 'visit', 'weight_log', 'message', 'ingredient', 'meal'];

interface Pending { resolve: (result: Result<unknown>) => void; reject: (error: DbError) => void; timer?: ReturnType<typeof setTimeout> }

let worker: Worker | null = null;
let ready: Promise<void> = Promise.resolve();
let release: (() => void) | null = null;
let progress: (boot: Boot) => void = () => {};
let closed: (() => void) | null = null;
let nextId = 0;
const pending = new Map<number, Pending>();
const listeners = new Set<(tables: string[]) => void>();
const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(LOCK);

const announce = (tables: string[]) => listeners.forEach((listener) => listener(tables));
const post = (message: ToWorker) => worker!.postMessage(message);

function stop(reason: string): void {
  worker?.terminate();
  worker = null;
  for (const call of pending.values()) {
    clearTimeout(call.timer);
    call.reject(new DbError({ code: '57P01', message: reason }));
  }
  pending.clear();
}

async function wipe(): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    const request = indexedDB.deleteDatabase(IDB_NAME);
    const timer = setTimeout(() => reject(new Error('The saved demo could not be removed. Close other tabs and reload.')), 8000);
    request.onsuccess = () => { clearTimeout(timer); resolve(); };
    request.onerror = () => { clearTimeout(timer); reject(request.error); };
  });
}

/** Starts a worker and resolves once it is ready or has failed. A damaged or old saved copy is rebuilt once. */
async function start(quiet = false, rebuilt = false): Promise<void> {
  const saved = (await indexedDB.databases?.())?.some((d) => d.name === IDB_NAME);
  const report = (boot: Boot) => { if (!quiet || boot.step === 'failed') progress(boot); };
  await new Promise<void>((done) => {
    const fail = (message: string) => { stop(message); report({ step: 'failed', message }); done(); };
    const mine = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    worker = mine;
    mine.onerror = (e) => fail(e.message || 'The database could not start');
    mine.onmessage = (event: MessageEvent<FromWorker>) => {
      if (mine !== worker) return;
      const message = event.data;
      if (message.type === 'boot') {
        report(message.boot);
        if (message.boot.step === 'ready' || message.boot.step === 'failed') done();
      } else if (message.type === 'rebuild') {
        mine.terminate();
        worker = null;
        if (rebuilt) return fail(message.reason);
        wipe().then(() => start(quiet, true)).then(done, (e: Error) => fail(e.message));
      } else if (message.type === 'change') {
        announce(message.tables);
      } else if (message.type === 'closed') {
        closed?.();
      } else {
        const call = pending.get(message.id);
        if (!call) return;
        pending.delete(message.id);
        clearTimeout(call.timer);
        if (message.type === 'result') call.resolve(message.result);
        else call.reject(new DbError(message.error));
      }
    };
    post({ type: 'boot', firstVisit: rebuilt || !saved });
  });
}

/** Holds the Web Lock for as long as this tab owns the database. */
function acquire(options: LockOptions): Promise<boolean> {
  if (!navigator.locks) return Promise.resolve(true);
  return new Promise((resolve) => {
    let granted = false;
    navigator.locks
      .request(LOCK, options, (lock) => {
        if (!lock) return resolve(false);
        granted = true;
        resolve(true);
        return new Promise<void>((done) => { release = done; });
      })
      .catch(() => {
        // either we gave up waiting, or another tab took the lock from us
        if (granted) {
          release = null;
          stop('Common Table is now open in another tab');
          progress({ step: 'blocked' });
        }
        resolve(false);
      });
  });
}

/** Another tab asked for the database: save, close, let go. */
async function handOver(): Promise<void> {
  if (!release) return;
  const letGo = release;
  release = null;
  if (worker) {
    await new Promise<void>((resolve) => {
      closed = resolve;
      setTimeout(resolve, 2000);
      post({ type: 'close' });
    });
    closed = null;
  }
  stop('Common Table is now open in another tab');
  letGo();
  progress({ step: 'blocked' });
}

if (channel) channel.onmessage = (event) => { if (event.data === 'release') void handOver(); };

export const db: Db = {
  boot(onProgress) {
    progress = onProgress;
    // a second call (React strict mode) joins the first instead of competing with it
    if (release || worker) return ready;
    ready = ready.then(async () => {
      if (worker) return;
      if (!release && !(await acquire({ ifAvailable: true }))) return progress({ step: 'blocked' });
      await start();
    });
    return ready;
  },

  takeOver() {
    ready = ready.then(async () => {
      if (worker) return;
      channel?.postMessage('release');
      // a frozen tab cannot answer, so after a moment the lock is taken from it
      if (!release && !(await acquire({ signal: AbortSignal.timeout(3000) })) && !(await acquire({ steal: true }))) return;
      await start();
    });
    return ready;
  },

  async run<A extends ActionName>(actor: Actor, action: A, args: Actions[A][0]): Promise<Result<Actions[A][1]>> {
    await ready;
    if (!worker) throw new DbError({ code: '57P03', message: 'The database is not open in this tab' });
    const id = ++nextId;
    return new Promise((resolve, reject) => {
      const call: Pending = { resolve: resolve as Pending['resolve'], reject };
      pending.set(id, call);
      if (action === 'ask') {
        call.timer = setTimeout(() => {
          pending.delete(id);
          stop('The database restarted');
          // every finished write is already saved, so a fresh worker picks up where this one was
          ready = start(true);
          reject(new DbError({ code: '57014', message: 'That query ran for more than 3 seconds, so it was stopped' }));
        }, ASK_LIMIT_MS);
      }
      post({ type: 'run', id, actor, action, args });
    });
  },

  onChange(listener) {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  },

  reset() {
    ready = ready.then(async () => {
      if (!release && navigator.locks) throw new DbError({ code: '57P03', message: 'Another tab owns the database' });
      stop('The demo is being rebuilt');
      await wipe();
      await start(false, true);
      announce(ALL_TABLES);
    });
    const done = ready;
    ready = ready.catch(() => {});
    return done;
  },
};
