import { rollBoard } from './board';
import type { Dictionary } from './dictionary';
import { seededRandom } from './rng';
import { solve } from './solver';
import type { Board, GridSize, MinLength, RoundConfig } from './types';

/** 3 letters = 1 point, then +1 per extra letter. */
export const wordPoints = (word: string): number => Math.max(1, word.length - 2);

/** Survival mode: seconds earned by a word, and the most the clock can hold. */
export const survivalBonus = (word: string): number => Math.min(12, 2 * word.length - 4);
export const SURVIVAL_CAP_SECONDS = 60;

/** Classic follows the player's options. Daily and Survival fix some of them. */
export function modeRules({ mode, size, seconds, minLength }: Omit<RoundConfig, 'seed'>): Omit<RoundConfig, 'seed'> {
  if (mode === 'daily') return { mode, size: 4, seconds: 120, minLength: 3 };
  if (mode === 'survival') return { mode, size, seconds: 30, minLength: 3 };
  return { mode, size, seconds, minLength };
}

export type Verdict = 'ok' | 'duplicate' | 'short' | 'invalid';

export function judge(word: string, dict: Dictionary, found: ReadonlySet<string>, minLength: number): Verdict {
  if (word.length < minLength) return 'short';
  if (found.has(word)) return 'duplicate';
  return dict.has(word) ? 'ok' : 'invalid';
}

/** The fewest words a board may hold, so nobody is stuck with a poor one. No upper limit: lucky boards are part of the fun. */
export const MIN_WORDS: Record<MinLength, Record<GridSize, number>> = {
  3: { 4: 80, 5: 175, 6: 275 },
  4: { 4: 50, 5: 120, 6: 195 },
  5: { 4: 25, 5: 60, 6: 100 },
};

/** Every board hides at least one everyday word this long. */
export const LONG_WORD: Record<GridSize, number> = { 4: 6, 5: 7, 6: 8 };
const MAX_ROLLS = 500;

/**
 * Rerolls until the board has a long everyday word and enough words overall.
 * Deterministic for a given seed.
 */
export function makeBoard(
  config: RoundConfig,
  dict: Dictionary,
  common: ReadonlySet<string>,
): { board: Board; solutions: string[] } {
  const rand = seededRandom(config.seed);
  const target = MIN_WORDS[config.minLength][config.size];
  const long = (word: string) => word.length >= LONG_WORD[config.size] && common.has(word);
  let best: { board: Board; solutions: string[] } | undefined;
  let fallback: typeof best;

  for (let roll = 1; roll <= MAX_ROLLS; roll++) {
    const board = rollBoard(config.size, rand);
    const solutions = solve(board, dict, config.minLength);
    if (!solutions.some(long)) fallback ??= { board, solutions };
    else if (!best || solutions.length > best.solutions.length) best = { board, solutions };
    if (best && best.solutions.length >= target) break;
  }
  // Out of rolls: settle for the fullest board that has a long word.
  return best ?? fallback!;
}
