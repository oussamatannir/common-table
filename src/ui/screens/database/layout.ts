// Where each table sits on the map, grouped by subject, on a grid of six columns
// and four rows. Arranged so that no link passes behind a table and only one pair
// of links crosses. A table that is not listed here gets a row of its own below.

export const COLS = 6;
export const ROWS = 4;

export const AREAS = [
  { id: 'people', label: 'People', col: 0, row: 0, cols: 2, rows: 3 },
  { id: 'visits', label: 'Visits', col: 0, row: 3, cols: 2, rows: 1 },
  { id: 'plan', label: 'Plan', col: 2, row: 0, cols: 1, rows: 4 },
  { id: 'food', label: 'Food', col: 3, row: 0, cols: 3, rows: 4 },
] as const;

export const PLACES: Record<string, [col: number, row: number]> = {
  message: [0, 0], person: [0, 1], dietitian: [0, 2], cook: [1, 0], client: [1, 2],
  visit: [0, 3], weight_log: [1, 3],
  plan_entry: [2, 0], client_allergy: [2, 2], clock: [2, 3],
  stock_delivery: [3, 1], allergen: [3, 3],
  meal: [4, 0], meal_ingredient: [4, 1], ingredient: [4, 2], ingredient_allergen: [4, 3], meal_slot: [5, 0],
};

export function place(names: string[]) {
  let extra = 0;
  return new Map(
    names.map((name) => {
      const known = PLACES[name];
      if (known) return [name, known] as const;
      const spot: [number, number] = [extra % COLS, ROWS + Math.floor(extra / COLS)];
      extra++;
      return [name, spot] as const;
    }),
  );
}
