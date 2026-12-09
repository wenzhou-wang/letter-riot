import { rollBoard } from './board';
import type { Dictionary } from './dictionary';
import { seededRandom } from './rng';
import { solve } from './solver';
import type { Board, GridSize, RoundConfig } from './types';

/** 3 letters = 1 point, then +1 per extra letter. */
export const wordPoints = (word: string): number => Math.max(1, word.length - 2);

/** Survival mode: seconds earned by a word, and the most the clock can hold. */
export const survivalBonus = (word: string): number => Math.min(12, 2 * word.length - 4);
export const SURVIVAL_CAP_SECONDS = 60;

export type Verdict = 'ok' | 'duplicate' | 'short' | 'invalid';

export function judge(word: string, dict: Dictionary, found: ReadonlySet<string>, minLength: number): Verdict {
  if (word.length < minLength) return 'short';
  if (found.has(word)) return 'duplicate';
  return dict.has(word) ? 'ok' : 'invalid';
}

const RICH_BOARD: Record<GridSize, number> = { 4: 80, 5: 180, 6: 300 };

/** Rerolls until the board has a satisfying number of words. Deterministic for a given seed. */
export function makeBoard(config: RoundConfig, dict: Dictionary): { board: Board; solutions: string[] } {
  const rand = seededRandom(config.seed);
  const target = RICH_BOARD[config.size] * (config.minLength === 3 ? 1 : 0.5);
  let best: { board: Board; solutions: string[] } | undefined;

  for (let attempt = 0; attempt < 25; attempt++) {
    const board = rollBoard(config.size, rand);
    const solutions = solve(board, dict, config.minLength);
    if (!best || solutions.length > best.solutions.length) best = { board, solutions };
    if (solutions.length >= target) break;
  }
  return best!;
}
