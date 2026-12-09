import { useEffect, useRef, useState } from 'preact/hooks';
import { pathToWord } from '../core/board';
import type { Dictionary } from '../core/dictionary';
import { judge, SURVIVAL_CAP_SECONDS, survivalBonus, wordPoints } from '../core/rules';
import type { Board, FoundWord, RoundConfig, RoundResult } from '../core/types';
import { BoardView, type Flash } from './BoardView';
import { sfx } from './sound';
import { TimerPill } from './TimerPill';

export interface Round {
  config: RoundConfig;
  board: Board;
  solutions: string[];
}

interface Props {
  round: Round;
  dict: Dictionary;
  scene: string;
  onFinish: (result: RoundResult) => void;
  onQuit: () => void;
}

const LABELS = { ok: 'Added', duplicate: 'Already added', short: 'Too short', invalid: 'Not a word' };

export function Game({ round, dict, scene, onFinish, onQuit }: Props) {
  const { config, board, solutions } = round;
  const [phase, setPhase] = useState<'countdown' | 'playing' | 'paused' | 'over'>('countdown');
  const [count, setCount] = useState(3);
  const [remaining, setRemaining] = useState(config.seconds * 1000);
  const [path, setPath] = useState<number[]>([]);
  const [turns, setTurns] = useState(0);
  const [found, setFound] = useState<FoundWord[]>([]);
  const [notice, setNotice] = useState<{ verdict: Flash['verdict']; text: string; id: number } | null>(null);
  const [rejected, setRejected] = useState<Flash | null>(null);

  const words = useRef<FoundWord[]>([]);
  const left = useRef(config.seconds * 1000);
  const endsAt = useRef(0);
  const noticeTimer = useRef(0);
  const rejectTimer = useRef(0);
  const score = found.reduce((sum, w) => sum + w.points, 0);

  useEffect(() => {
    if (phase !== 'countdown') return;
    if (count > 0) sfx.count();
    else sfx.go();
    const id = setTimeout(() => (count > 0 ? setCount(count - 1) : setPhase('playing')), count > 0 ? 700 : 500);
    return () => clearTimeout(id);
  }, [phase, count]);

  useEffect(() => {
    if (phase !== 'playing') return;
    endsAt.current = performance.now() + left.current;
    let lastWarned = 0;
    const id = setInterval(() => {
      const ms = Math.max(0, endsAt.current - performance.now());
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
      left.current = Math.max(0, endsAt.current - performance.now());
    };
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

  // Leaving the app pauses the clock.
  useEffect(() => {
    const hide = () => document.hidden && setPhase((p) => (p === 'over' ? p : 'paused'));
    document.addEventListener('visibilitychange', hide);
    return () => {
      document.removeEventListener('visibilitychange', hide);
      clearTimeout(noticeTimer.current);
      clearTimeout(rejectTimer.current);
    };
  }, []);

  const submit = (selected: number[]) => {
    if (phase !== 'playing' || selected.length < 2) return;
    const word = pathToWord(board, selected);
    const verdict = judge(word, dict, new Set(words.current.map((w) => w.word)), config.minLength);
    let text: string;

    if (verdict === 'ok') {
      const points = wordPoints(word);
      words.current = [{ word, points }, ...words.current];
      setFound(words.current);
      sfx.good(word.length);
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

    setNotice({ verdict, text, id: performance.now() });
    clearTimeout(noticeTimer.current);
    noticeTimer.current = window.setTimeout(() => setNotice(null), 900);
    // Only a rejected word colors its tiles after release, and only for a blink.
    setRejected(verdict === 'ok' ? null : { path: selected, verdict });
    clearTimeout(rejectTimer.current);
    rejectTimer.current = window.setTimeout(() => setRejected(null), 180);
  };

  const select = (next: number[]) => {
    if (next.length > path.length) sfx.tile(next.length);
    if (next.length) {
      setNotice(null);
      setRejected(null);
    }
    setPath(next);
  };

  const seconds = Math.ceil(remaining / 1000);
  const full = config.mode === 'survival' ? SURVIVAL_CAP_SECONDS : config.seconds;
  const playing = phase === 'playing';

  return (
    <main class={`screen game scene-${scene} ${phase === 'over' ? 'time-up' : ''}`}>
      <header class="hud">
        <button class="round-button" onClick={() => setPhase('paused')} aria-label="Pause">❚❚</button>
        <TimerPill seconds={seconds} fraction={remaining / 1000 / full} />
        <div class="score" key={score}>
          <small>Score</small>
          {score}
        </div>
      </header>
      <div class="word-line" aria-live="polite">
        {phase === 'over' ? (
          <span class="bubble">Time's up!</span>
        ) : path.length > 0 ? (
          <span class="bubble">{pathToWord(board, path)}</span>
        ) : (
          notice && (
            <div class={`feedback ${notice.verdict}`} key={notice.id}>
              <span class="label">{LABELS[notice.verdict]}</span>
              <span class="bubble">{notice.text}</span>
            </div>
          )
        )}
      </div>

      <BoardView
        board={board}
        path={path}
        turns={turns}
        flash={rejected}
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
