// Scores live in one Durable Object's built-in SQLite database. Everything for the leaderboard goes through it.
import { DurableObject } from 'cloudflare:workers';
import { KEEP, TOP, type BoardView, type ScorePost, type ScoreRow } from '../../src/core/scores';

const DAY_MS = 24 * 60 * 60 * 1000;
/** Daily boards older than this are deleted. */
const KEEP_DAYS = 30;

export class Leaderboard extends DurableObject {
  constructor(ctx: DurableObjectState, env: unknown) {
    super(ctx, env as never);
    const sql = ctx.storage.sql;
    sql.exec(`CREATE TABLE IF NOT EXISTS scores (
      board TEXT NOT NULL, player TEXT NOT NULL, name TEXT NOT NULL, score INTEGER NOT NULL,
      words INTEGER NOT NULL, longest TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (board, player))`);
    sql.exec('CREATE INDEX IF NOT EXISTS ranked ON scores (board, score DESC, at)');
  }

  /**
   * A daily board keeps each player's first score, and every other board their best.
   * A name change applies to all of that player's rows.
   */
  record(board: string, player: string, post: Omit<ScorePost, 'key'>): BoardView {
    const sql = this.ctx.storage.sql;
    const now = Date.now();
    const daily = board.startsWith('daily:');

    if (post.score !== undefined) {
      const old = sql.exec<{ score: number }>('SELECT score FROM scores WHERE board = ? AND player = ?', board, player).toArray()[0];
      if (!old) {
        sql.exec('INSERT INTO scores VALUES (?, ?, ?, ?, ?, ?, ?)', board, player, post.name!, post.score, post.words ?? 0, post.longest ?? '', now);
        sql.exec(
          'DELETE FROM scores WHERE board = ? AND player NOT IN (SELECT player FROM scores WHERE board = ? ORDER BY score DESC, at LIMIT ?)',
          board, board, KEEP,
        );
        if (daily) sql.exec("DELETE FROM scores WHERE board LIKE 'daily:%' AND board < ?", `daily:${new Date(now - KEEP_DAYS * DAY_MS).toISOString().slice(0, 10)}`);
      } else if (!daily && post.score > old.score) {
        sql.exec('UPDATE scores SET score = ?, words = ?, longest = ?, at = ? WHERE board = ? AND player = ?', post.score, post.words ?? 0, post.longest ?? '', now, board, player);
      }
    }
    if (post.name) sql.exec('UPDATE scores SET name = ? WHERE player = ? AND name != ?', post.name, player, post.name);
    return this.view(board, player);
  }

  private view(board: string, player: string): BoardView {
    const sql = this.ctx.storage.sql;
    const rows = sql
      .exec<{ player: string; name: string; score: number; words: number; longest: string }>(
        'SELECT player, name, score, words, longest FROM scores WHERE board = ? ORDER BY score DESC, at ASC LIMIT ?', board, TOP,
      )
      .toArray();

    // Equal scores share a place.
    let rank = 0;
    let last = -1;
    const entries: ScoreRow[] = rows.map((r, i) => {
      if (r.score !== last) rank = i + 1;
      last = r.score;
      return { rank, name: r.name, score: r.score, words: r.words, longest: r.longest, you: r.player === player };
    });
    const total = sql.exec<{ n: number }>('SELECT COUNT(*) AS n FROM scores WHERE board = ?', board).one().n;

    let you = entries.find((e) => e.you) ?? null;
    if (!you) {
      const mine = sql.exec<{ score: number }>('SELECT score FROM scores WHERE board = ? AND player = ?', board, player).toArray()[0];
      if (mine) {
        const ahead = sql.exec<{ n: number }>('SELECT COUNT(*) AS n FROM scores WHERE board = ? AND score > ?', board, mine.score).one().n;
        you = { rank: ahead + 1, score: mine.score } as ScoreRow;
      }
    }
    return { entries, total, you: you && { rank: you.rank, score: you.score } };
  }
}
