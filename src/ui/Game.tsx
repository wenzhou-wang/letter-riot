import { useEffect, useRef, useState } from 'preact/hooks';
import { pathToWord } from '../core/board';
import { HINT_AFTER, hintTiles, pickHint } from '../core/hints';
import type { Rival } from '../core/challenge';
import type { Dictionary } from '../core/dictionary';
import { judge, SURVIVAL_CAP_SECONDS, survivalBonus, wordPoints } from '../core/rules';
import type { Board, FoundWord, RoundConfig, RoundResult } from '../core/types';
import { BoardView, type Flash } from './BoardView';
import { sfx } from './sound';
import { TimerPill } from './TimerPill';
import { useWakeLock } from './wakeLock';

export interface Round {
  config: RoundConfig;
  board: Board;
  solutions: string[];
}

/** A shared round: the clock belongs to the room, so there is no pausing. */
export interface Live {
  startsAt: number;
  endsAt: number;
  /** Words already counted, when rejoining mid-round. */
  words: string[];
  onWord: (word: string) => void;
}

interface Props {
  /** Everyday words. Giving it turns on hints for a player who gets stuck. */
  hints?: ReadonlySet<string>;
  live?: Live;
  /** Whose score to beat, in a round opened from a challenge link. */
  rival?: Rival;
  round: Round;
  dict: Dictionary;
  onFinish: (result: RoundResult) => void;
  onQuit: () => void;
}

const LABELS = { ok: 'Added', duplicate: 'Already added', short: 'Too short', invalid: 'Not a word' };

export function Game({ round, dict, live, rival, hints, onFinish, onQuit }: Props) {
  const { config, board, solutions } = round;
  const [phase, setPhase] = useState<'countdown' | 'playing' | 'paused' | 'over'>(() =>
    live && Date.now() >= live.startsAt ? 'playing' : 'countdown',
  );
  const [count, setCount] = useState(3);
  const [leaving, setLeaving] = useState(false);
  const [remaining, setRemaining] = useState(() =>
    live ? Math.max(0, Math.min(config.seconds * 1000, live.endsAt - Date.now())) : config.seconds * 1000,
  );
  const [path, setPath] = useState<number[]>([]);
  const [turns, setTurns] = useState(0);
  const [found, setFound] = useState<FoundWord[]>(() =>
    (live?.words ?? []).map((word) => ({ word, points: wordPoints(word) })).reverse(),
  );
  const [notice, setNotice] = useState<{ verdict: Flash['verdict']; label: string; text: string; id: number } | null>(null);
  const [flash, setFlash] = useState<Flash | null>(null);

  const words = useRef<FoundWord[]>(found);
  const [hint, setHint] = useState<number[]>([]);
  /** Seconds played since the last attempt, the word being hinted, and how many tiles show. */
  const idle = useRef(0);
  const target = useRef<number[] | null>(null);
  const shown = useRef(0);
  const left = useRef(config.seconds * 1000);
  const endsAt = useRef(0);
  const score = found.reduce((sum, w) => sum + w.points, 0);
  // A long think must not dim the screen, but a paused game may.
  useWakeLock(phase === 'countdown' || phase === 'playing');

  useEffect(() => {
    if (phase !== 'countdown') return;
    if (count > 0) sfx.count();
    else sfx.go();
    if (live) return;
    const id = setTimeout(() => (count > 0 ? setCount(count - 1) : setPhase('playing')), count > 0 ? 700 : 500);
    return () => clearTimeout(id);
  }, [phase, count]);

  // Shared rounds count down to the same moment on every phone.
  useEffect(() => {
    if (!live || phase !== 'countdown') return;
    const id = setInterval(() => {
      const ms = live.startsAt - Date.now();
      if (ms <= 0) setPhase('playing');
      else setCount(ms > 600 ? Math.min(3, Math.ceil((ms - 600) / 800)) : 0);
    }, 50);
    return () => clearInterval(id);
  }, [phase]);

  useEffect(() => {
    if (phase !== 'playing') return;
    // Wall-clock time for shared rounds: it keeps running while a phone sleeps.
    const now = () => (live ? Date.now() : performance.now());
    endsAt.current = live ? live.endsAt : now() + left.current;
    let lastWarned = 0;
    const id = setInterval(() => {
      const ms = Math.max(0, endsAt.current - now());
      setRemaining(ms);
      const second = Math.ceil(ms / 1000);
      if (second <= 5 && second > 0 && second !== lastWarned) {
        lastWarned = second;
        sfx.warn();
      }
      if (ms === 0) {
        clearInterval(id);
        sfx.end();
        setPath([]);
        setPhase('over');
      }
    }, 100);
    return () => {
      clearInterval(id);
      left.current = Math.max(0, endsAt.current - now());
    };
  }, [phase]);

  // Stuck for a while? Light up the start of a word, then a little more every few seconds.
  useEffect(() => {
    if (phase !== 'playing' || !hints) return;
    const id = setInterval(() => {
      if (++idle.current < HINT_AFTER) return;
      target.current ??= pickHint(board, solutions, new Set(words.current.map((w) => w.word)), hints);
      const tiles = target.current ? hintTiles(target.current, idle.current) : [];
      if (tiles.length === shown.current) return;
      if (shown.current === 0) sfx.hint();
      shown.current = tiles.length;
      setHint(tiles);
    }, 1000);
    return () => clearInterval(id);
  }, [phase]);

  // Hold on the final board for a moment, then show results.
  useEffect(() => {
    if (phase !== 'over') return;
    const id = setTimeout(() => {
      const list = words.current;
      onFinish({ config, board, solutions, found: list, score: list.reduce((s, w) => s + w.points, 0) });
    }, 1500);
    return () => clearTimeout(id);
  }, [phase]);

  // Leaving the app pauses the clock, except in a shared round.
  useEffect(() => {
    if (live) return;
    const hide = () => document.hidden && setPhase((p) => (p === 'over' ? p : 'paused'));
    document.addEventListener('visibilitychange', hide);
    return () => document.removeEventListener('visibilitychange', hide);
  }, []);

  const submit = (selected: number[]) => {
    if (phase !== 'playing' || selected.length < 2) return;
    // Any attempt counts as trying: the hint goes away and the wait starts over.
    idle.current = 0;
    target.current = null;
    if (shown.current) setHint([]);
    shown.current = 0;
    const word = pathToWord(board, selected);
    const verdict = judge(word, dict, new Set(words.current.map((w) => w.word)), config.minLength);
    let label = LABELS[verdict];
    let text: string;

    if (verdict === 'ok') {
      const points = wordPoints(word);
      if (rival && score <= rival.score && score + points > rival.score) label = 'You take the lead!';
      words.current = [{ word, points }, ...words.current];
      setFound(words.current);
      sfx.good(word.length);
      live?.onWord(word);
      text = `${word} +${points}`;
      if (config.mode === 'survival') {
        const bonus = survivalBonus(word);
        const now = performance.now();
        endsAt.current = Math.min(endsAt.current + bonus * 1000, now + SURVIVAL_CAP_SECONDS * 1000);
        text += ` · +${bonus}s`;
      }
    } else {
      if (verdict === 'duplicate') sfx.duplicate();
      else sfx.bad();
      text = word;
    }

    // The label stays until the next word starts; the tiles run their own short animation.
    setNotice({ verdict, label, text, id: performance.now() });
    setFlash({ path: selected, verdict });
  };

  const select = (next: number[]) => {
    if (next.length > path.length) sfx.tile(next.length);
    if (next.length) {
      setNotice(null);
      setFlash(null);
    }
    setPath(next);
  };

  const seconds = Math.ceil(remaining / 1000);
  const full = config.mode === 'survival' ? SURVIVAL_CAP_SECONDS : config.seconds;
  const playing = phase === 'playing';
  // A long drag on a big board gets smaller letters, so it still fits above the board.
  const bubble = (text: string) => <span class={`bubble ${text.length > 16 ? 'long' : ''}`}>{text}</span>;

  return (
    <main class={`screen game ${phase === 'over' ? 'time-up' : ''}`}>
      <header class="hud">
        <button class="round-button" onClick={() => (live ? setLeaving(true) : setPhase('paused'))} aria-label={live ? 'Leave game' : 'Pause'}>
          {live ? '✕' : '❚❚'}
        </button>
        <TimerPill seconds={seconds} fraction={remaining / 1000 / full} />
        <div class="score" key={score}>
          <small>{!rival ? 'Score' : score > rival.score ? 'Ahead!' : `Beat ${rival.score}`}</small>
          {score}
        </div>
      </header>
      <div class="word-line" aria-live="polite">
        {phase === 'over' ? (
          <span class="bubble">Time's up!</span>
        ) : path.length > 0 ? (
          bubble(pathToWord(board, path))
        ) : (
          notice && (
            <div class={`feedback ${notice.verdict}`} key={notice.id}>
              <span class="label">{notice.label}</span>
              {bubble(notice.text)}
            </div>
          )
        )}
      </div>

      <BoardView
        board={board}
        path={path}
        turns={turns}
        flash={flash}
        hint={playing ? hint : undefined}
        concealed={phase === 'countdown' || phase === 'paused'}
        onPath={playing ? select : undefined}
        onSubmit={submit}
      />

      <div class="found">
        {found.length === 0 && <p class="note">{solutions.length} words are hiding in this board.</p>}
        {found.map((w) => (
          <span class="chip" key={w.word}>{w.word} <b>{w.points}</b></span>
        ))}
      </div>

      <button class="secondary" onClick={() => setTurns(turns + 1)}>↻ Rotate board</button>

      {phase === 'countdown' && (
        <div class="overlay">
          {/* SVG layers: CSS stroke plus shadow renders badly on variable fonts. */}
          <svg class="countdown" viewBox="0 0 300 200" key={count}>
            {[15, 12, 9, 6, 3].map((depth) => (
              <text class="depth" x="150" y={150 + depth} key={depth}>{count || 'GO'}</text>
            ))}
            <text class="face" x="150" y="150">{count || 'GO'}</text>
          </svg>
        </div>
      )}
      {leaving && phase !== 'over' && (
        <div class="overlay paused">
          <h2>Leave game?</h2>
          <button class="primary" onClick={() => setLeaving(false)}>Keep playing</button>
          <button class="secondary" onClick={onQuit}>Leave</button>
        </div>
      )}
      {phase === 'paused' && (
        <div class="overlay paused">
          <h2>Paused</h2>
          <button class="primary" onClick={() => setPhase('playing')}>Resume</button>
          <button class="secondary" onClick={onQuit}>Quit round</button>
        </div>
      )}
    </main>
  );
}
