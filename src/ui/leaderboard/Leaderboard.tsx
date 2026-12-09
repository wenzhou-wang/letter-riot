import { useEffect, useState } from 'preact/hooks';
import type { BoardView } from '../../core/scores';
import type { GridSize, Mode } from '../../core/types';
import { Choice } from '../Home';
import { TIMERS, today, type Saved } from '../storage';
import { loadBoard } from './api';

export interface Start {
  mode: Mode;
  size: GridSize;
  seconds: number;
  minLength: 3 | 4;
}

interface Props {
  start: Start;
  saved: Saved;
  onChange: (patch: Partial<Saved>) => void;
  onClose: () => void;
}

const MODES: { id: Mode; name: string; blurb: string }[] = [
  { id: 'daily', name: 'Daily', blurb: 'One board a day' },
  { id: 'classic', name: 'Classic', blurb: 'All time' },
  { id: 'survival', name: 'Survival', blurb: 'All time' },
];

type Data = { state: 'loading' } | { state: 'error' } | { state: 'ready'; view: BoardView };

/** Slides over whatever screen is open, so that screen keeps its place underneath. */
export function Leaderboard({ start, saved, onChange, onClose }: Props) {
  const [mode, setMode] = useState(start.mode);
  const [size, setSize] = useState(start.size);
  const [seconds, setSeconds] = useState(TIMERS.includes(start.seconds) ? start.seconds : saved.seconds);
  const [minLength, setMinLength] = useState(start.minLength);
  const [daysAgo, setDaysAgo] = useState(0);
  const [data, setData] = useState<Data>({ state: 'loading' });
  const [retry, setRetry] = useState(0);
  const [draft, setDraft] = useState(saved.name);

  const board =
    mode === 'daily'
      ? `daily:${today(new Date(Date.now() - daysAgo * 86_400_000))}`
      : mode === 'survival'
        ? `survival:${size}:30:3`
        : `classic:${size}:${seconds}:${minLength}`;

  useEffect(() => {
    let current = true;
    setData({ state: 'loading' });
    loadBoard(board).then(
      (view) => current && setData({ state: 'ready', view }),
      () => current && setData({ state: 'error' }),
    );
    return () => {
      current = false;
    };
  }, [board, retry]);

  const rename = () => {
    const name = draft.trim();
    if (!name || name === saved.name) return;
    onChange({ name });
    // Only someone who already posts has anything on the server to rename.
    if (saved.leaderboard) loadBoard(board, name).then((view) => setData({ state: 'ready', view }), () => {});
  };

  const view = data.state === 'ready' ? data.view : null;
  return (
    <main class="screen home sheet leaderboard">
      <button class="round-button back" onClick={onClose} aria-label="Close leaderboard">✕</button>
      <h2>Leaderboard</h2>

      <div class="modes">
        {MODES.map((m) => (
          <button key={m.id} class={`mode ${m.id === mode ? 'on' : ''}`} aria-pressed={m.id === mode} onClick={() => setMode(m.id)}>
            <strong>{m.name}</strong>
            <small>{m.blurb}</small>
          </button>
        ))}
      </div>

      <section class="panel">
        {mode === 'daily' ? (
          <Choice<number> label="Day" value={daysAgo} options={[[0, 'Today'], [1, 'Yesterday']]} onPick={setDaysAgo} />
        ) : (
          <Choice<GridSize> label="Board" value={size} options={[[4, '4×4'], [5, '5×5'], [6, '6×6']]} onPick={setSize} />
        )}
        {mode === 'classic' && (
          <>
            <Choice label="Time" value={seconds} options={TIMERS.map((t) => [t, `${t}s`])} onPick={setSeconds} />
            <Choice<3 | 4> label="Shortest word" value={minLength} options={[[3, '3 letters'], [4, '4 letters']]} onPick={setMinLength} />
          </>
        )}
      </section>

      <section class="panel ranks" aria-live="polite">
        {data.state === 'loading' && <p class="note">Loading…</p>}
        {data.state === 'error' && (
          <>
            <p class="note">Can't reach the leaderboard.</p>
            <button class="link" onClick={() => setRetry(retry + 1)}>Try again</button>
          </>
        )}
        {view && view.entries.length === 0 && <p class="note">No scores yet. Be the first!</p>}
        {view && view.entries.length > 0 && (
          <ol class="standings">
            {view.entries.map((e, i) => (
              <li class={e.you ? 'me' : ''} key={i}>
                <b>{e.rank}</b>
                <span>
                  {e.name}
                  <small>{e.words} {e.words === 1 ? 'word' : 'words'}{e.longest && ` · ${e.longest}`}</small>
                </span>
                <strong>{e.score}</strong>
              </li>
            ))}
            {view.you && !view.entries.some((e) => e.you) && (
              <li class="me apart">
                <b>{view.you.rank}</b>
                <span>You</span>
                <strong>{view.you.score}</strong>
              </li>
            )}
          </ol>
        )}
      </section>

      <section class="panel">
        <label class="choice">
          <span>Your name</span>
          <input
            class="text-input"
            value={draft}
            maxLength={14}
            autoComplete="nickname"
            enterKeyHint="done"
            onInput={(e) => setDraft(e.currentTarget.value)}
            onBlur={rename}
            onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
          />
        </label>
        <Choice<number>
          label="Post my scores after each round"
          value={saved.leaderboard ? 1 : 0}
          options={[[1, 'On'], [0, 'Off']]}
          onPick={(on) => {
            const name = draft.trim() || saved.name;
            if (on && !name) return;
            onChange({ leaderboard: on === 1, name });
          }}
        />
        {!draft.trim() && !saved.leaderboard && <p class="note">Pick a name to start posting scores.</p>}
      </section>
    </main>
  );
}
