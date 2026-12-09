import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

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
