// How much of a board was found, by word length.

export interface LengthStat {
  length: number;
  /** Words of this length on the board. */
  total: number;
  found: number;
}

/** Longest first, like the word lists. */
export function byLength(solutions: readonly string[], found: ReadonlySet<string>): LengthStat[] {
  const stats = new Map<number, LengthStat>();
  for (const word of solutions) {
    const stat = stats.get(word.length) ?? { length: word.length, total: 0, found: 0 };
    stat.total++;
    if (found.has(word)) stat.found++;
    stats.set(word.length, stat);
  }
  return [...stats.values()].sort((a, b) => b.length - a.length);
}

/** Whole percent, but never 0% once something was found, nor 100% before everything is. */
export function percent(found: number, total: number): number {
  if (total === 0) return 0;
  const rounded = Math.round((found * 100) / total);
  return found > 0 && found < total ? Math.min(99, Math.max(1, rounded)) : rounded;
}
