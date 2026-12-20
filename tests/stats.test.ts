import { describe, expect, it } from 'vitest';
import { byLength, percent } from '../src/core/stats';

describe('progress by word length', () => {
  const solutions = ['cat', 'act', 'tac', 'cats', 'acts', 'cast', 'scat', 'facts', 'cases'];

  it('counts words and finds per length, longest first', () => {
    expect(byLength(solutions, new Set(['cat', 'act', 'facts']))).toEqual([
      { length: 5, total: 2, found: 1 },
      { length: 4, total: 4, found: 0 },
      { length: 3, total: 3, found: 2 },
    ]);
  });

  it('ignores found words that are not on the list', () => {
    expect(byLength(['cat'], new Set(['dog']))).toEqual([{ length: 3, total: 1, found: 0 }]);
  });

  it('has no rows for an empty board', () => {
    expect(byLength([], new Set())).toEqual([]);
  });

  it('rounds to whole percent without showing false extremes', () => {
    expect(percent(1, 2)).toBe(50);
    expect(percent(1, 300)).toBe(1);
    expect(percent(299, 300)).toBe(99);
    expect(percent(0, 10)).toBe(0);
    expect(percent(10, 10)).toBe(100);
    expect(percent(0, 0)).toBe(0);
  });
});
