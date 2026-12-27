import { expect, test } from 'vitest';
import { tokenize } from './sql.ts';

test('keeps every character and marks the parts', () => {
  const sql = "SELECT count(*), 'it''s' FROM plan_entry -- note\nWHERE client_id = $1 LIMIT 20;";
  const tokens = tokenize(sql);
  expect(tokens.map((t) => t.text).join('')).toBe(sql);
  const of = (kind: string) => tokens.filter((t) => t.kind === kind).map((t) => t.text);
  expect(of('keyword')).toEqual(['SELECT', 'FROM', 'WHERE', 'LIMIT']);
  expect(of('string')).toEqual(["'it''s'"]);
  expect(of('param')).toEqual(['$1']);
  expect(of('call')).toEqual(['count']);
  expect(of('comment')).toEqual(['-- note']);
});
