import { describe, expect, it } from 'vitest';
import { findPath, isAdjacent, MAX_SAME, pathToWord, rollBoard } from '../src/core/board';
import { Dictionary } from '../src/core/dictionary';
import { seededRandom } from '../src/core/rng';
import { judge, makeBoard, survivalBonus, wordPoints } from '../src/core/rules';
import { solve } from '../src/core/solver';
import type { Board, GridSize } from '../src/core/types';

const dict = new Dictionary(['cat', 'cats', 'act', 'quit', 'tac', 'dog', 'at']);
const board: Board = {
  size: 4,
  cells: ['C', 'A', 'X', 'X', 'X', 'T', 'S', 'X', 'QU', 'I', 'X', 'X', 'X', 'X', 'X', 'X'],
};

describe('board', () => {
  it('treats diagonals as adjacent and does not wrap rows', () => {
    expect(isAdjacent(4, 0, 5)).toBe(true);
    expect(isAdjacent(4, 3, 4)).toBe(false);
    expect(isAdjacent(4, 0, 0)).toBe(false);
  });

  it('rolls one face per cell for every size, repeatably', () => {
    for (const size of [4, 5, 6] as GridSize[]) {
      const a = rollBoard(size, seededRandom('x'));
      expect(a.cells).toHaveLength(size * size);
      expect(a).toEqual(rollBoard(size, seededRandom('x')));
    }
  });

  it('never repeats a letter too often, even with a stuck random source', () => {
    for (const size of [4, 5, 6] as GridSize[]) {
      const rand = seededRandom('repeats');
      for (const roll of [() => 0, () => 0.999999, ...Array<typeof rand>(300).fill(rand)]) {
        const { cells } = rollBoard(size, roll);
        for (const face of cells) expect(cells.filter((c) => c === face).length).toBeLessThanOrEqual(MAX_SAME[size]);
      }
    }
  });

  it('finds a path, including multi-letter faces', () => {
    const path = findPath(board, 'quit')!;
    expect(pathToWord(board, path)).toBe('quit');
    expect(findPath(board, 'dog')).toBeNull();
  });
});

describe('dictionary and solver', () => {
  it('checks words and prefixes', () => {
    expect(dict.has('cat')).toBe(true);
    expect(dict.has('ca')).toBe(false);
    expect(dict.hasPrefix('ca')).toBe(true);
    expect(dict.hasPrefix('zz')).toBe(false);
  });

  it('returns only traceable words of the minimum length, longest first', () => {
    expect(solve(board, dict, 3)).toEqual(['cats', 'quit', 'act', 'cat', 'tac']);
    expect(solve(board, dict, 4)).toEqual(['cats', 'quit']);
  });
});

describe('rules', () => {
  it('scores and judges words', () => {
    expect(wordPoints('cat')).toBe(1);
    expect(wordPoints('planets')).toBe(5);
    expect(survivalBonus('cat')).toBe(2);
    expect(judge('at', dict, new Set(), 3)).toBe('short');
    expect(judge('cat', dict, new Set(['cat']), 3)).toBe('duplicate');
    expect(judge('xyz', dict, new Set(), 3)).toBe('invalid');
    expect(judge('act', dict, new Set(), 3)).toBe('ok');
  });

  it('builds the same board for the same seed', () => {
    const config = { mode: 'daily', size: 4, seconds: 90, minLength: 3, seed: '2026-12-08' } as const;
    const deal = () => makeBoard(config, dict, new Set()).board;
    expect(deal()).toEqual(deal());
  });
});
