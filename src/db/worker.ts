// The database lives here, off the main thread, so the screen never freezes.
// One message in per action, one message out. Calls run one at a time.
import initdbUrl from '@electric-sql/pglite/initdb.wasm?url';
import dataUrl from '@electric-sql/pglite/pglite.data?url';
import wasmUrl from '@electric-sql/pglite/pglite.wasm?url';
import type { PGlite } from '@electric-sql/pglite';
import { runAction, WRITES } from './actions.ts';
import { build, localDate, open, state } from './build.ts';
import { toDbError } from './errors.ts';
import { ENGINE_BYTES, STORE, type FromWorker, type ToWorker } from './protocol.ts';

let db: PGlite | undefined;
let queue: Promise<unknown> = Promise.resolve();
const changed = new Set<string>();

const send = (message: FromWorker) => postMessage(message);

async function download(url: string, arrived: (bytes: number) => void): Promise<ArrayBuffer> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Could not download the database engine (${response.status})`);
  const counted = response.body!.pipeThrough(new TransformStream<Uint8Array<ArrayBuffer>, Uint8Array<ArrayBuffer>>({
    transform(chunk, out) { arrived(chunk.byteLength); out.enqueue(chunk); },
  }));
  return new Response(counted).arrayBuffer();
}

/** relaxedDurability keeps reads quick; after a write we wait until IndexedDB really has it. */
const flush = () => db!.runExclusive(async () => { await db!.fs?.syncToFs(false); });

async function boot(firstVisit: boolean): Promise<void> {
  const step = (name: 'download' | 'start' | 'schema' | 'people' | 'ready') => send({ type: 'boot', boot: { step: name, firstVisit } });
  let downloaded = false;
  try {
    step('download');
    let bytes = 0;
    let shown = 0;
    const arrived = (more: number) => {
      bytes += more;
      const percent = Math.min(100, Math.floor((bytes / ENGINE_BYTES) * 100));
      if (percent === shown) return;
      shown = percent;
      send({ type: 'boot', boot: { step: 'download', firstVisit, percent } });
    };
    const [wasm, initdb, data] = await Promise.all([wasmUrl, initdbUrl, dataUrl].map((url) => download(url, arrived))) as [ArrayBuffer, ArrayBuffer, ArrayBuffer];
    const pgliteWasmModule = await WebAssembly.compile(wasm);
    const initdbWasmModule = await WebAssembly.compile(initdb);
    downloaded = true;

    step('start');
    db = await open({ dataDir: `idb://${STORE}`, relaxedDurability: true, pgliteWasmModule, initdbWasmModule, fsBundle: new Blob([data]) });
    const found = await state(db);
    if (found === 'outdated') return send({ type: 'rebuild', reason: 'The demo changed since your last visit' });
    if (found === 'empty') {
      firstVisit = true; // an interrupted first visit left a database with nothing in it
      await build(db, localDate(), step);
      await flush();
    }
    await db.listen('changed', (table) => changed.add(table));
    step('ready');
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    // a download problem will not be cured by deleting the saved database
    if (downloaded) send({ type: 'rebuild', reason: message });
    else send({ type: 'boot', boot: { step: 'failed', message } });
  }
}

async function run(message: Extract<ToWorker, { type: 'run' }>): Promise<void> {
  const { id, actor, action, args } = message;
  try {
    if (!db) throw new Error('The database is not ready');
    const result = await runAction(db, actor, action, args as never);
    if (WRITES.has(action)) await flush();
    // notifications arrive just after the commit; give them one turn of the loop
    await new Promise((resolve) => setTimeout(resolve));
    if (changed.size) {
      send({ type: 'change', tables: [...changed] });
      changed.clear();
    }
    send({ type: 'result', id, result });
  } catch (e) {
    send({ type: 'error', id, error: toDbError(e, (e as { sql?: [] }).sql ?? []).plain() });
  }
}

// relaxedDurability also saves in the background without waiting. Queries keep running meanwhile, so a
// temporary file can vanish under that copy (ErrnoError, seen in Safari's engine). Nothing is lost:
// every write is followed by flush() above, which is awaited and holds queries back until it is done.
addEventListener('unhandledrejection', (event) => {
  if ((event.reason as { name?: string } | null)?.name === 'ErrnoError') event.preventDefault();
});

onmessage = (event: MessageEvent<ToWorker>) => {
  const message = event.data;
  queue = queue.then(async () => {
    if (message.type === 'boot') await boot(message.firstVisit);
    else if (message.type === 'run') await run(message);
    else {
      if (db) await flush().then(() => db!.close()).catch(() => {});
      send({ type: 'closed' });
    }
  });
};
