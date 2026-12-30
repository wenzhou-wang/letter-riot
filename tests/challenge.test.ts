import { describe, expect, it } from 'vitest';
import { boardLetters, decodeChallenge, encodeChallenge, type Challenge } from '../src/core/challenge';
import { remember } from '../src/ui/storage';

const cells = ['QU', 'U', 'I', 'E', 'T', 'S', 'A', 'N', 'R', 'O', 'D', 'L', 'C', 'H', 'P', 'M'];
const classic: Challenge = {
  config: { mode: 'classic', size: 4, seconds: 90, minLength: 5, seed: `challenge:${boardLetters({ size: 4, cells })}` },
  board: { size: 4, cells },
  rival: { name: 'Ann', score: 84, words: 23 },
};
const change = (at: number, value: string) => {
  const parts = atob(encodeChallenge(classic)).split('|');
  parts[at] = value;
  return btoa(parts.join('|'));
};

describe('challenge links', () => {
  it('bring back the same board, rules and score', () => {
    expect(decodeChallenge(encodeChallenge(classic))).toEqual(classic);
  });

  it('work for every mode and size', () => {
    for (const size of [4, 5, 6] as const) {
      const board = { size, cells: Array.from({ length: size * size }, (_, i) => cells[i % 16]) };
      const survival: Challenge = { ...classic, board, config: { mode: 'survival', size, seconds: 30, minLength: 3, seed: `challenge:${boardLetters(board)}` } };
      expect(decodeChallenge(encodeChallenge(survival))).toEqual(survival);
    }
    const daily: Challenge = { ...classic, config: { mode: 'daily', size: 4, seconds: 120, minLength: 3, seed: 'daily:2026-12-29' } };
    expect(decodeChallenge(encodeChallenge(daily))).toEqual(daily);
  });

  it('keep names in any script, and survive half an emoji', () => {
    for (const name of ['Zoë', '小明', 'A|B', '😂😂', '']) {
      expect(decodeChallenge(encodeChallenge({ ...classic, rival: { ...classic.rival, name } }))?.rival.name).toBe(name);
    }
    expect(decodeChallenge(encodeChallenge({ ...classic, rival: { ...classic.rival, name: 'Bo\ud83d' } }))?.rival.name).toBe('Bo');
  });

  it("use only characters that chat apps keep in a link, and don't show the letters", () => {
    const code = encodeChallenge(classic);
    expect(code).toMatch(/^[\w-]+$/);
    expect(code).not.toContain(boardLetters(classic.board));
  });

  it('refuse a link that was cut off or changed', () => {
    const code = encodeChallenge(classic);
    for (const bad of ['', 'hello', '%%%', code.slice(0, 20), code.slice(0, -12)]) expect(decodeChallenge(bad)).toBeNull();
    // Version, mode, size, seconds, shortest word, letters, score, words, day.
    for (const [at, value] of [[0, '2'], [1, 'chess'], [2, '7'], [2, '5'], [3, '45'], [4, '2'], [5, 'abc'], [6, '9999'], [6, '-1'], [7, 'x']] as const) {
      expect(decodeChallenge(change(at, value))).toBeNull();
    }
    expect(decodeChallenge(change(1, 'daily'))).toBeNull();
  });
});

describe('boards seen in challenges', () => {
  it('keep the first score', () => {
    const started = remember({}, 'ABCD', null);
    expect(started).toEqual({ ABCD: null });
    const finished = remember(started, 'ABCD', 40);
    expect(finished).toEqual({ ABCD: 40 });
    expect(remember(remember(finished, 'ABCD', null), 'ABCD', 90)).toEqual({ ABCD: 40 });
  });

  it('forget the oldest', () => {
    let seen = {};
    for (let i = 0; i < 60; i++) seen = remember(seen, `B${i}`, i);
    expect(Object.keys(seen)).toHaveLength(50);
    expect(seen).not.toHaveProperty('B9');
    expect(seen).toHaveProperty('B59');
  });
});
