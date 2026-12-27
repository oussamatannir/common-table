/** Writes parameter values into a statement for reading. One pass, so a value is never read as a placeholder. */
export function fill(sql: string, params: unknown[]): string {
  return sql.replace(/\$(\d+)/g, (placeholder, n) => {
    const i = Number(n) - 1;
    return i >= 0 && i < params.length ? `'${show(params[i])}'` : placeholder;
  });
}

export const show = (v: unknown) => (v === null ? 'null' : typeof v === 'object' ? JSON.stringify(v) : String(v));
