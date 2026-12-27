import { describe, expect, test } from 'vitest';
import { fill } from './fill.ts';

describe('parameters written into a statement', () => {
  test('a note with $& or $2 is shown as typed', () => {
    expect(fill('select $1, $2', ['less salt $& more $2 and $1', 'second'])).toBe("select 'less salt $& more $2 and $1', 'second'");
  });

  test('a placeholder without a value stays, and $10 is not $1', () => {
    expect(fill('select $1, $10, $3', ['a', 'b'])).toBe("select 'a', $10, $3");
  });
});
