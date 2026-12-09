import { findPath } from './board';
import type { Rand } from './rng';
import type { Board } from './types';

/** Seconds of play without a word before the first hint, then one more tile every HINT_STEP. */
export const HINT_AFTER = 20;
export const HINT_STEP = 8;

/** A path spelling an unfound word: everyday words first, short ones first. */
export function pickHint(
  board: Board,
  solutions: readonly string[],
  found: ReadonlySet<string>,
  common: ReadonlySet<string>,
  rand: Rand = Math.random,
): number[] | null {
  const open = solutions.filter((word) => !found.has(word));
  const everyday = open.filter((word) => common.has(word));
  const easiest = (everyday.length ? everyday : open).sort((a, b) => a.length - b.length || a.localeCompare(b)).slice(0, 8);
  const word = easiest[Math.floor(rand() * easiest.length)];
  return word ? findPath(board, word) : null;
}

/** How much of the hinted path to show after this many idle seconds. Never the whole word. */
export function hintTiles(path: number[], idleSeconds: number): number[] {
  if (idleSeconds < HINT_AFTER) return [];
  return path.slice(0, Math.min(path.length - 1, 1 + Math.floor((idleSeconds - HINT_AFTER) / HINT_STEP)));
}
