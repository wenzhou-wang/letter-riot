import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Dictionary } from '../src/core/dictionary';
import { LONG_WORD, makeBoard } from '../src/core/rules';
import type { GridSize } from '../src/core/types';

const words = new Set(readFileSync('public/words.txt', 'utf8').split('\n'));

describe('word list', () => {
  it('accepts everyday words, in American and British spelling', () => {
    for (const word of ['cat', 'oak', 'lutes', 'quartz', 'color', 'colour', 'emoji', 'podcast', 'trove', 'selfie']) {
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

  it('always hide a long everyday word, on every size and setting', () => {
    for (const size of [4, 5, 6] as GridSize[]) {
      for (const minLength of [3, 4] as const) {
        for (let i = 0; i < 60; i++) {
          const config = { mode: 'classic', size, seconds: 90, minLength, seed: `deal-${size}-${minLength}-${i}` } as const;
          const { solutions } = makeBoard(config, dict, common);
          const long = solutions.some((word) => word.length >= LONG_WORD[size] && common.has(word));
          expect(long, config.seed).toBe(true);
        }
      }
    }
  }, 120_000);
});
