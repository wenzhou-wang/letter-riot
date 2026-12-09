import { describe, expect, it } from 'vitest';
import { pathToWord } from '../src/core/board';
import { HINT_AFTER, HINT_STEP, hintTiles, pickHint } from '../src/core/hints';
import type { Board } from '../src/core/types';

const board: Board = {
  size: 4,
  cells: ['C', 'A', 'X', 'X', 'X', 'T', 'S', 'X', 'QU', 'I', 'X', 'X', 'X', 'X', 'X', 'X'],
};
const solutions = ['cat', 'cats', 'act', 'quit'];

describe('hints', () => {
  it('points at a word that has not been found, preferring everyday words', () => {
    const path = pickHint(board, solutions, new Set(['cat']), new Set(['cats', 'act']), () => 0)!;
    expect(['act', 'cats']).toContain(pathToWord(board, path));
    // Only "quit" is left, uncommon or not.
    expect(pathToWord(board, pickHint(board, solutions, new Set(['cat', 'cats', 'act']), new Set())!)).toBe('quit');
  });

  it('has nothing to say once every word is found', () => {
    expect(pickHint(board, solutions, new Set(solutions), new Set())).toBeNull();
  });

  it('waits, shows the first tile, then one more every few seconds, never the whole word', () => {
    const path = [0, 1, 5, 6];
    expect(hintTiles(path, HINT_AFTER - 1)).toEqual([]);
    expect(hintTiles(path, HINT_AFTER)).toEqual([0]);
    expect(hintTiles(path, HINT_AFTER + HINT_STEP)).toEqual([0, 1]);
    expect(hintTiles(path, HINT_AFTER + 100)).toEqual([0, 1, 5]);
    expect(hintTiles([0, 1], HINT_AFTER + 100)).toEqual([0]);
  });
});
