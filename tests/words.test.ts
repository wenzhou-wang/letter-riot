import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Dictionary } from '../src/core/dictionary';
import { LONG_WORD, makeBoard, MIN_WORDS } from '../src/core/rules';
import { MIN_LENGTHS, type GridSize } from '../src/core/types';

const words = new Set(readFileSync('public/words.txt', 'utf8').split('\n'));

describe('word list', () => {
  it('accepts everyday words, in American and British spelling', () => {
    for (const word of ['cat', 'oak', 'lutes', 'quartz', 'color', 'colour', 'emoji', 'podcast', 'selfie']) {
      expect(words.has(word), word).toBe(true);
    }
  });

  it('rejects obscure letter strings', () => {
    for (const word of ['waul', 'wus', 'eft', 'qat', 'oes', 'vau', 'zoa', 'fer', 'erg', 'pyx']) {
      expect(words.has(word), word).toBe(false);
    }
  });
});

describe('dealt boards', () => {
  const dict = new Dictionary([...words]);
  const common = new Set(readFileSync('public/common.txt', 'utf8').split('\n'));

  it('always hold enough words and a long everyday one, on every size and setting', () => {
    for (const size of [4, 5, 6] as GridSize[]) {
      for (const minLength of MIN_LENGTHS) {
        for (let i = 0; i < 60; i++) {
          const config = { mode: 'classic', size, seconds: 90, minLength, seed: `deal-${size}-${minLength}-${i}` } as const;
          const { solutions } = makeBoard(config, dict, common);
          const long = solutions.some((word) => word.length >= LONG_WORD[size] && common.has(word));
          expect(long, config.seed).toBe(true);
          expect(solutions.length, config.seed).toBeGreaterThanOrEqual(MIN_WORDS[minLength][size]);
        }
      }
    }
  }, 120_000);

  const daily = (day: string) => makeBoard({ mode: 'daily', size: 4, seconds: 120, minLength: 3, seed: `daily:${day}` }, dict, common);

  it('give the same daily puzzle on every phone, with enough words', () => {
    expect(daily('2026-12-28').board.cells.join(' ')).toBe('A T O H T H S E E S T N I S G A');
    for (let day = 1; day <= 31; day++) {
      expect(daily(`2027-01-${String(day).padStart(2, '0')}`).solutions.length).toBeGreaterThanOrEqual(MIN_WORDS[3][4]);
    }
  });
});
