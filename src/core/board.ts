import type { Rand } from './rng';
import type { Board, GridSize } from './types';

const DICE_16 = [
  'AAEEGN', 'ABBJOO', 'ACHOPS', 'AFFKPS', 'AOOTTW', 'CIMOTU', 'DEILRX', 'DELRVY',
  'DISTTY', 'EEGHNW', 'EEINSU', 'EHRTVW', 'EIOSST', 'ELRTTY', 'HIMNUQ', 'HLNNRZ',
];

const DICE_25 = [
  'AAAFRS', 'AAEEEE', 'AAFIRS', 'ADENNN', 'AEEEEM', 'AEEGMU', 'AEGMNN', 'AFIRSY', 'BJKQXZ',
  'CCENST', 'CEIILT', 'CEILPT', 'CEIPST', 'DDHNOT', 'DHHLOR', 'DHLNOR', 'DHLNOR', 'EIIITT',
  'EMOTTT', 'ENSSSU', 'FIPRSY', 'GORRVW', 'IPRRRY', 'NOOTUW', 'OOOTTU',
];

const DICE: Record<GridSize, string[]> = {
  4: DICE_16,
  5: DICE_25,
  6: [...DICE_25, ...DICE_16.slice(0, 11)],
};

export function rollBoard(size: GridSize, rand: Rand): Board {
  const dice = [...DICE[size]];
  for (let i = dice.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [dice[i], dice[j]] = [dice[j], dice[i]];
  }
  const cells = dice.map((die) => {
    const face = die[Math.floor(rand() * die.length)];
    return face === 'Q' ? 'QU' : face;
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
