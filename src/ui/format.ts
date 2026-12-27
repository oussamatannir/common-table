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
/** A database message, ended like a sentence. */
export const sentence = (s: string) => (/[.!?]$/.test(s.trim()) ? s.trim() : `${s.trim()}.`);
const RULES: Record<string, string> = {
  meal_name_key: 'Another meal already has that name.',
  meal_slug_key: 'Another meal already has a name too close to that one.',
  meal_name_length: 'A meal name needs 3 to 60 characters.',
  meal_description_length: 'A description can be 300 characters at most.',
  meal_ingredient_quantity_positive: 'Every ingredient needs an amount above zero.',
  visit_no_double_booking: 'That time was just taken. Pick another one.',
  visit_in_office_hours: 'Visits are between 09:00 and 17:00.',
  visit_on_a_weekday: 'There are no visits at weekends.',
  weight_log_plausible: 'Enter a weight between 30 and 300 kg.',
  message_length: 'A message needs 1 to 500 characters.',
  plan_entry_note_length: 'A note can be 200 characters at most.',
};
/** A refusal in plain words: the broken rule by name, or what the database said. */
export const explain = (e: unknown) => {
  const { constraint, message } = e as { constraint?: string; message?: string };
  return (constraint && RULES[constraint]) || sentence(message ?? String(e));
};
