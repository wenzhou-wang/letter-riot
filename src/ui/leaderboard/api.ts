import { leaderboardKey, type BoardView } from '../../core/scores';
import type { RoundResult } from '../../core/types';
import { playerKey, SERVER_URL } from '../party/config';

async function call(board: string, body: object): Promise<BoardView> {
  const res = await fetch(`${SERVER_URL.replace(/^ws/, 'http')}/scores/${encodeURIComponent(board)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ key: playerKey(), ...body }),
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`leaderboard ${res.status}`);
  return res.json();
}

/** Look at a board. Giving a name also renames you on every board. */
export const loadBoard = (board: string, name?: string): Promise<BoardView> => call(board, name ? { name } : {});

export function postScore(result: RoundResult, name: string): Promise<BoardView> {
  const longest = result.found.map((w) => w.word).sort((a, b) => b.length - a.length)[0] ?? '';
  return call(leaderboardKey(result.config), { name, score: result.score, words: result.found.length, longest });
}
