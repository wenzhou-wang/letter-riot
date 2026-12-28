import { describe, expect, it } from 'vitest';
import { leaderboardKey, MAX_SCORE, parsePost, validBoard } from '../src/core/scores';

const now = Date.UTC(2026, 11, 9, 15);
const base = { size: 4 as const, seconds: 90, minLength: 3 as const };

describe('leaderboard boards', () => {
  it('names a board after the day for daily, and after the setup for the rest', () => {
    expect(leaderboardKey({ ...base, mode: 'daily', seed: 'daily:2026-12-09' })).toBe('daily:2026-12-09');
    expect(leaderboardKey({ ...base, mode: 'classic', seed: 'x' })).toBe('classic:4:90:3');
    expect(leaderboardKey({ ...base, mode: 'survival', seconds: 30, seed: 'x' })).toBe('survival:4:30:3');
  });

  it('accepts real boards and nothing else', () => {
    for (const key of ['daily:2026-12-09', 'daily:2026-12-08', 'classic:5:60:4', 'classic:4:90:5', 'survival:6:30:3']) expect(validBoard(key, now, true)).toBe(true);
    for (const key of ['', 'classic:7:90:3', 'classic:4:90:6', 'survival:4:30:5', 'classic:4:45:3', 'survival:4:90:3', 'daily:2026-13-40', 'daily:nope', 'x'.repeat(200)]) {
      expect(validBoard(key, now, false)).toBe(false);
    }
  });

  it('lets you look at last week but only post in the last couple of days', () => {
    expect(validBoard('daily:2026-12-03', now, false)).toBe(true);
    expect(validBoard('daily:2026-12-03', now, true)).toBe(false);
    expect(validBoard('daily:2026-12-20', now, false)).toBe(false);
  });
});

describe('posting a score', () => {
  const key = 'phone-secret-key';

  it('cleans the name and keeps the numbers', () => {
    expect(parsePost({ key, name: '  Ann   Lee  ', score: 12, words: 5, longest: 'tiger' })).toEqual({
      post: { key, name: 'Ann Lee', score: 12, words: 5, longest: 'tiger' },
    });
  });

  it('can just look, or just rename', () => {
    expect(parsePost({ key })).toEqual({ post: { key } });
    expect(parsePost({ key, name: 'Bo' })).toEqual({ post: { key, name: 'Bo' } });
  });

  it('turns away junk', () => {
    for (const body of [null, 'x', {}, { key: 'short' }, { key, score: 5 }, { key, name: 'A', score: 0 }, { key, name: 'A', score: MAX_SCORE + 1 }, { key, name: 'A', score: 1.5 }, { key, name: '   ', score: 3 }]) {
      expect(parsePost(body)).toHaveProperty('error');
    }
  });

  it('drops a made-up longest word instead of storing it', () => {
    expect(parsePost({ key, name: 'A', score: 3, longest: '<script>' })).toMatchObject({ post: { longest: '' } });
  });
});
