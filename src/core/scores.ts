// Leaderboard rules shared by the app and the server.
import { cleanName } from './party';
import type { RoundConfig } from './types';

export const MAX_SCORE = 2000;
export const MAX_WORDS = 600;
/** Rows shown, and rows kept per board. */
export const TOP = 50;
export const KEEP = 200;

export interface ScorePost {
  /** This phone's secret. The server stores only a hash of it. */
  key: string;
  /** Leave out the score to just look at the board (or to change your name). */
  name?: string;
  score?: number;
  words?: number;
  longest?: string;
}

export interface ScoreRow {
  rank: number;
  name: string;
  score: number;
  words: number;
  longest: string;
  you: boolean;
}

export interface BoardView {
  entries: ScoreRow[];
  total: number;
  you: { rank: number; score: number } | null;
}

/**
 * Which board a round belongs to. A daily puzzle is one board per day; every other
 * setup is its own all-time board, matching the personal bests kept on the phone.
 */
export const leaderboardKey = (c: Pick<RoundConfig, 'mode' | 'size' | 'seconds' | 'minLength' | 'seed'>): string =>
  c.mode === 'daily' ? c.seed : `${c.mode}:${c.size}:${c.seconds}:${c.minLength}`;

const DAY_MS = 24 * 60 * 60 * 1000;

/** Daily boards are named by the player's local date, so allow for time zones. */
export function validBoard(key: string, now: number, write: boolean): boolean {
  const day = key.match(/^daily:(\d{4})-(\d{2})-(\d{2})$/);
  if (day) {
    const date = Date.UTC(+day[1], +day[2] - 1, +day[3]);
    const age = (now - date) / DAY_MS;
    return !Number.isNaN(age) && age >= -2 && age <= (write ? 2 : 8);
  }
  return /^classic:[456]:(60|90|120):[345]$/.test(key) || /^survival:[456]:30:3$/.test(key);
}

const whole = (n: unknown, max: number): n is number => Number.isInteger(n) && (n as number) >= 0 && (n as number) <= max;

export function parsePost(body: unknown): { post: ScorePost } | { error: string } {
  const b = body as Record<string, unknown> | null;
  if (!b || typeof b !== 'object') return { error: 'Bad request' };
  if (typeof b.key !== 'string' || b.key.length < 8 || b.key.length > 64) return { error: 'Bad key' };
  const post: ScorePost = { key: b.key };

  if (b.name !== undefined) {
    if (typeof b.name !== 'string' || !b.name.trim()) return { error: 'Bad name' };
    post.name = cleanName(b.name);
  }
  if (b.score !== undefined) {
    if (!whole(b.score, MAX_SCORE) || b.score < 1) return { error: 'Bad score' };
    if (!post.name) return { error: 'A name is needed to post a score' };
    post.score = b.score;
    post.words = whole(b.words, MAX_WORDS) ? b.words : 0;
    post.longest = typeof b.longest === 'string' && /^[a-z]{0,24}$/.test(b.longest) ? b.longest : '';
  }
  return { post };
}
