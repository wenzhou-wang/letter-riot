import type { GridSize, MinLength, Mode, RoundConfig } from '../core/types';

export interface Saved {
  mode: Mode;
  size: GridSize;
  seconds: number;
  minLength: MinLength;
  muted: boolean;
  /** Shown to friends in multiplayer. */
  name: string;
  /** Opted in to posting scores to the leaderboard. Nothing is sent until then. */
  leaderboard: boolean;
  best: Record<string, number>;
  /** First score of each day; later plays are practice. */
  daily: Record<string, number>;
}

const KEY = 'letter-riot:v1';
export const TIMERS = [60, 90, 120];

const DEFAULTS: Saved = {
  mode: 'classic',
  size: 4,
  seconds: 90,
  minLength: 3,
  muted: false,
  name: '',
  leaderboard: false,
  best: {},
  daily: {},
};

export function loadSaved(): Saved {
  try {
    const saved: Saved = { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') };
    if (!TIMERS.includes(saved.seconds)) saved.seconds = DEFAULTS.seconds;
    return saved;
  } catch {
    return { ...DEFAULTS };
  }
}

export function persist(saved: Saved): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(saved));
  } catch {
    // Private browsing: progress just isn't kept.
  }
}

export function today(date = new Date()): string {
  const two = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}

export function configFor(saved: Saved): RoundConfig {
  const seed = `${Date.now()}-${Math.random()}`;
  switch (saved.mode) {
    case 'daily':
      return { mode: 'daily', size: 4, seconds: 120, minLength: 3, seed: `daily:${today()}` };
    case 'survival':
      return { mode: 'survival', size: saved.size, seconds: 30, minLength: 3, seed };
    default:
      return { mode: 'classic', size: saved.size, seconds: saved.seconds, minLength: saved.minLength, seed };
  }
}

export const bestKey = (c: RoundConfig): string => `${c.mode}:${c.size}:${c.seconds}:${c.minLength}`;
