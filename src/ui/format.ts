import type { Day, Slot } from '../contract.ts';

const date = (day: Day) => new Date(`${day.slice(0, 10)}T12:00:00Z`);
const fmt = (day: Day, options: Intl.DateTimeFormatOptions) => date(day).toLocaleDateString('en-GB', { timeZone: 'UTC', ...options });

export const addDays = (day: Day, n: number): Day => new Date(date(day).getTime() + n * 864e5).toISOString().slice(0, 10);
export const mondayOf = (day: Day): Day => addDays(day, -((date(day).getUTCDay() + 6) % 7));
/** "Mon 28" */
export const shortDay = (day: Day) => `${fmt(day, { weekday: 'short' })} ${date(day).getUTCDate()}`;
/** "Monday" */
export const weekday = (day: Day) => fmt(day, { weekday: 'long' });
/** "28 Dec" */
export const dayMonth = (day: Day) => fmt(day, { day: 'numeric', month: 'short' });
/** "Wed 30 Dec" */
export const fullDay = (day: Day) => `${shortDay(day)} ${fmt(day, { month: 'short' })}`;
/** "Sat 2 Jan, 10:30" from YYYY-MM-DDTHH:MM */
export const dayTime = (at: string) => `${fullDay(at)}, ${at.slice(11, 16)}`;
export const num = (n: number) => Math.round(n).toLocaleString('en-US');
export const kg = (n: number) => n.toFixed(1);
export const SLOTS: Slot[] = ['breakfast', 'lunch', 'dinner'];
export const SLOT_NAME: Record<Slot, string> = { breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner' };
/** ["Tree nuts", "Milk"] -> "tree nuts and milk" */
export const list = (items: string[]) => new Intl.ListFormat('en-GB').format(items.map((i) => i.toLowerCase()));
