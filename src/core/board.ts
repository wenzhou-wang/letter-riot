import type { Rand } from './rng';
import type { Board, GridSize } from './types';

/**
 * How often each letter is picked. Based on how many everyday words use it, with rare letters
 * lifted a little. Whole numbers, so every phone builds the same Daily board from the same seed.
 */
const LETTERS = Object.entries({
  E: 89, S: 74, I: 74, R: 68, A: 67, N: 66, T: 65, O: 55, L: 51, D: 46, C: 44, G: 40, U: 39,
  P: 34, M: 31, H: 28, B: 23, F: 20, Y: 19, V: 17, K: 14, W: 14, Z: 6, X: 5, J: 4, Q: 4,
});

/** The most times one letter may appear on a board. */
export const MAX_SAME: Record<GridSize, number> = { 4: 3, 5: 4, 6: 5 };

export function rollBoard(size: GridSize, rand: Rand): Board {
  const used = new Map<string, number>();
  const cells = Array.from({ length: size * size }, () => {
    const open = LETTERS.filter(([letter]) => (used.get(letter) ?? 0) < MAX_SAME[size]);
    let at = rand() * open.reduce((sum, [, weight]) => sum + weight, 0);
    const [letter] = open.find(([, weight]) => (at -= weight) < 0)!;
    used.set(letter, (used.get(letter) ?? 0) + 1);
    return letter === 'Q' ? 'QU' : letter;
  });
  return { size, cells };
}

export function isAdjacent(size: number, a: number, b: number): boolean {
  if (a === b) return false;
  const dr = Math.abs(Math.floor(a / size) - Math.floor(b / size));
  const dc = Math.abs((a % size) - (b % size));
  return dr <= 1 && dc <= 1;
}

export function neighbors(size: number): number[][] {
  return Array.from({ length: size * size }, (_, a) =>
    Array.from({ length: size * size }, (_, b) => b).filter((b) => isAdjacent(size, a, b)),
  );
}

export function pathToWord(board: Board, path: number[]): string {
  return path.map((i) => board.cells[i]).join('').toLowerCase();
}

/** First path on the board that spells `word`, or null. */
export function findPath(board: Board, word: string): number[] | null {
  const near = neighbors(board.size);
  const path: number[] = [];

  const walk = (cell: number, at: number): boolean => {
    const face = board.cells[cell].toLowerCase();
    if (path.includes(cell) || !word.startsWith(face, at)) return false;
    path.push(cell);
    const next = at + face.length;
    if (next === word.length || near[cell].some((n) => walk(n, next))) return true;
    path.pop();
    return false;
  };

  return board.cells.some((_, i) => walk(i, 0)) ? path : null;
}
