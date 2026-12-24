// The Daily puzzle's original boards. Delete this file, and its use in rules.ts, once NEW_DAILY has passed.
import type { Rand } from './rng';
import type { Board } from './types';

/** The first day whose puzzle uses the new letters and word minimum. Before it, a change would swap a board people are playing. */
export const NEW_DAILY = 'daily:2026-12-28';
export const OLD_DAILY_WORDS = 60;
export const OLD_DAILY_ROLLS = 25;

const DICE = [
  'AAEEGN', 'ABBJOO', 'ACHOPS', 'AFFKPS', 'AOOTTW', 'CIMOTU', 'DEILRX', 'DELRVY',
  'DISTTY', 'EEGHNW', 'EEINSU', 'EHRTVW', 'EIOSST', 'ELRTTY', 'HIMNUQ', 'HLNNRZ',
];

export function rollDice(rand: Rand): Board {
  const dice = [...DICE];
  for (let i = dice.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [dice[i], dice[j]] = [dice[j], dice[i]];
  }
  const cells = dice.map((die) => {
    const face = die[Math.floor(rand() * die.length)];
    return face === 'Q' ? 'QU' : face;
  });
  return { size: 4, cells };
}
