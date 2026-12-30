import { modeRules } from '../core/rules';
import { TIMERS, type GridSize, type MinLength, type Mode, type RoundConfig } from '../core/types';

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
  /** Boards from challenge links, by their letters: the first score, or null when that round never finished. */
  seen: Record<string, number | null>;
}

const KEY = 'letter-riot:v1';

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
  seen: {},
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

export const configFor = (options: Pick<Saved, 'mode' | 'size' | 'seconds' | 'minLength'>): RoundConfig => ({
  ...modeRules(options),
  seed: options.mode === 'daily' ? `daily:${today()}` : `${Date.now()}-${Math.random()}`,
});

const KEEP_SEEN = 50;

/** Notes a challenge board. The first score stays; the oldest boards are forgotten. */
export function remember(seen: Saved['seen'], letters: string, score: number | null): Saved['seen'] {
  const { [letters]: before = null, ...rest } = seen;
  return Object.fromEntries([...Object.entries(rest), [letters, before ?? score]].slice(-KEEP_SEEN));
}

export const bestKey = (c: RoundConfig): string => `${c.mode}:${c.size}:${c.seconds}:${c.minLength}`;
