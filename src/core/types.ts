export type GridSize = 4 | 5 | 6;
/** The choices for the shortest word that counts. */
export const MIN_LENGTHS = [3, 4, 5] as const;
export type MinLength = (typeof MIN_LENGTHS)[number];
/** The choices for the length of a round, in seconds. */
export const TIMERS = [60, 90, 120];
export type Mode = 'classic' | 'daily' | 'survival';

export interface Board {
  size: GridSize;
  /** Row-major faces, uppercase. A face can be more than one letter ("QU"). */
  cells: string[];
}

export interface RoundConfig {
  mode: Mode;
  size: GridSize;
  seconds: number;
  minLength: MinLength;
  /** Same seed + same word list = same board (daily puzzle, and multiplayer later). */
  seed: string;
}

export interface FoundWord {
  word: string;
  points: number;
}

export interface RoundResult {
  config: RoundConfig;
  board: Board;
  solutions: string[];
  found: FoundWord[];
  score: number;
}
