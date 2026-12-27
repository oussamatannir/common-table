import { useSyncExternalStore } from 'react';
import { clearTrace } from './trace.ts';

export type Seat = 'dietitian' | 'kitchen' | 'client' | 'database';
export interface Route { seat: Seat | null; screen: string; params: string[] }

const SEATS: Seat[] = ['dietitian', 'kitchen', 'client', 'database'];

export function parse(hash: string): Route {
  const [seat, screen = '', ...params] = hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  return SEATS.includes(seat as Seat) ? { seat: seat as Seat, screen, params } : { seat: null, screen: '', params: [] };
}

/** href for a screen: href('dietitian', 'clients', 3) */
export const href = (seat?: Seat, ...rest: (string | number)[]) => `#/${seat ? [seat, ...rest].join('/') : ''}`;
export function go(seat?: Seat, ...rest: (string | number)[]) {
  location.hash = href(seat, ...rest);
}

function subscribe(onChange: () => void) {
  // The drawer describes the screen in front of you, so it starts empty on a new one.
  const listener = (e: HashChangeEvent) => {
    const a = parse(new URL(e.oldURL).hash);
    const b = parse(new URL(e.newURL).hash);
    if (a.seat !== b.seat || a.screen !== b.screen) clearTrace();
    onChange();
  };
  addEventListener('hashchange', listener);
  return () => removeEventListener('hashchange', listener);
}

export function useRoute(): Route {
  const hash = useSyncExternalStore(subscribe, () => location.hash);
  return parse(hash);
}
