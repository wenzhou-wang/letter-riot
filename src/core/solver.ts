import { neighbors } from './board';
import type { Dictionary } from './dictionary';
import type { Board } from './types';

/** Every dictionary word of at least `minLength` letters that can be traced on the board. */
export function solve(board: Board, dict: Dictionary, minLength: number): string[] {
  const near = neighbors(board.size);
  const faces = board.cells.map((c) => c.toLowerCase());
  const used = new Array<boolean>(faces.length).fill(false);
  const found = new Set<string>();

  const walk = (cell: number, prefix: string) => {
    const word = prefix + faces[cell];
    if (!dict.hasPrefix(word)) return;
    if (word.length >= minLength && dict.has(word)) found.add(word);
    used[cell] = true;
    for (const next of near[cell]) if (!used[next]) walk(next, word);
    used[cell] = false;
  };

  faces.forEach((_, i) => walk(i, ''));
  return [...found].sort((a, b) => b.length - a.length || a.localeCompare(b));
}
