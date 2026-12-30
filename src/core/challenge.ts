// "Beat my score" links. The link carries the letters themselves, not a seed, so an old link
// still opens the same board after the letter weights or the word list change.
import { modeRules } from './rules';
import { MAX_SCORE, MAX_WORDS } from './scores';
import { MIN_LENGTHS, TIMERS, type Board, type GridSize, type MinLength, type Mode, type RoundConfig } from './types';

export interface Rival {
  /** Empty when the sender never typed a name. */
  name: string;
  score: number;
  words: number;
}

export interface Challenge {
  config: RoundConfig;
  board: Board;
  rival: Rival;
}

const VERSION = '1';

/** The board as one string, which also names it on this phone. */
export const boardLetters = (board: Board): string => board.cells.join('').replaceAll('QU', 'Q');

export const dailyDate = (config: RoundConfig): string => (config.mode === 'daily' ? config.seed.replace('daily:', '') : '');

/** Encoded rather than readable, so the letters aren't given away before the clock starts. */
export function encodeChallenge({ config, board, rival }: Challenge): string {
  // Half an emoji, cut off by the name's length limit, can't be encoded.
  const name = encodeURIComponent(rival.name.replace(/\p{Cs}/gu, ''));
  const { mode, size, seconds, minLength } = config;
  const text = [VERSION, mode, size, seconds, minLength, boardLetters(board), rival.score, rival.words, dailyDate(config), name].join('|');
  return btoa(text).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
}

const whole = (text: string, max: number): boolean => /^\d{1,4}$/.test(text) && +text <= max;

/** Null for a link that was cut off or tampered with. */
export function decodeChallenge(code: string): Challenge | null {
  try {
    const parts = atob(code.replaceAll('-', '+').replaceAll('_', '/')).split('|');
    const [version, mode, size, seconds, minLength, letters, score, words, day, name] = parts;
    if (version !== VERSION || parts.length !== 10) return null;
    if (!['classic', 'daily', 'survival'].includes(mode) || !['4', '5', '6'].includes(size)) return null;
    if (mode === 'classic' && !(TIMERS.includes(+seconds) && MIN_LENGTHS.includes(+minLength as MinLength))) return null;
    if (!/^[A-Z]+$/.test(letters) || !whole(score, MAX_SCORE) || !whole(words, MAX_WORDS)) return null;
    if (mode === 'daily' && (!/^\d{4}-\d{2}-\d{2}$/.test(day) || Number.isNaN(Date.parse(day)))) return null;

    const rules = modeRules({ mode: mode as Mode, size: +size as GridSize, seconds: +seconds, minLength: +minLength as MinLength });
    if (letters.length !== rules.size ** 2) return null;
    return {
      config: { ...rules, seed: mode === 'daily' ? `daily:${day}` : `challenge:${letters}` },
      board: { size: rules.size, cells: [...letters].map((c) => (c === 'Q' ? 'QU' : c)) },
      rival: { name: decodeURIComponent(name).replace(/\s+/g, ' ').trim().slice(0, 14), score: +score, words: +words },
    };
  } catch {
    return null;
  }
}
