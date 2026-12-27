import { useSyncExternalStore } from 'react';
import type { ActionName, SqlStep } from '../contract.ts';

/** What the "Behind this screen" drawer shows: the latest run of each action on this screen. */
export interface Trace { action: ActionName; change: boolean; sql: SqlStep[]; ms: number; ranAs: string | null; error: { code: string; message: string } | null }

let entries: Trace[] = [];
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function addTrace(t: Trace) {
  entries = [t, ...entries.filter((e) => e.action !== t.action)].slice(0, 6);
  emit();
}
export function clearTrace() {
  entries = [];
  emit();
}
export function useTrace(): Trace[] {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => entries,
  );
}
