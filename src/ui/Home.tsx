import { MIN_LENGTHS, type GridSize, type MinLength, type Mode } from '../core/types';
import { SoundIcon, TrophyIcon } from './Icons';
import { Logo } from './Logo';
import { bestKey, configFor, TIMERS, today, type Saved } from './storage';

/** The leaderboard lists its tabs in this order too. */
export const MODES: { id: Mode; name: string; blurb: string }[] = [
  { id: 'classic', name: 'Classic', blurb: 'Beat the clock' },
  { id: 'daily', name: 'Daily', blurb: 'One board a day' },
  { id: 'survival', name: 'Survival', blurb: 'Words add time' },
];

export const LENGTHS = MIN_LENGTHS.map((n): [MinLength, string] => [n, `${n} letters`]);

export function Choice<T extends number>(props: { label: string; value: T; options: [T, string][]; onPick: (v: T) => void }) {
  return (
    <div class="choice">
      <span>{props.label}</span>
      <div class="segments">
        {props.options.map(([value, text]) => (
          <button key={value} class={value === props.value ? 'on' : ''} aria-pressed={value === props.value} onClick={() => props.onPick(value)}>
            {text}
          </button>
        ))}
      </div>
    </div>
  );
}

interface Props {
  saved: Saved;
  status: 'loading' | 'ready' | 'error';
  onChange: (patch: Partial<Saved>) => void;
  onPlay: () => void;
  /** Missing when no room server is configured. */
  onFriends?: () => void;
  onLeaderboard?: () => void;
  onRetry: () => void;
}

export function Home({ saved, status, onChange, onPlay, onFriends, onLeaderboard, onRetry }: Props) {
  const { mode } = saved;
  const daily = saved.daily[today()];
  const best = saved.best[bestKey(configFor(saved))];

  return (
    <main class="screen home">
      <button class="round-button sound" onClick={() => onChange({ muted: !saved.muted })} aria-label={saved.muted ? 'Turn sound on' : 'Turn sound off'}>
        <SoundIcon muted={saved.muted} />
      </button>
      {/* In the free corner, so the solo layout stays as it was. */}
      {onFriends && <button class="secondary friends" onClick={onFriends}>Play with friends</button>}
      {onLeaderboard && <button class="round-button trophy" onClick={onLeaderboard} aria-label="Leaderboard"><TrophyIcon /></button>}
      <Logo />

      <div class="modes">
        {MODES.map((m) => (
          <button key={m.id} class={`mode ${m.id === mode ? 'on' : ''}`} aria-pressed={m.id === mode} onClick={() => onChange({ mode: m.id })}>
            <strong>{m.name}</strong>
            <small>{m.blurb}</small>
          </button>
        ))}
      </div>

      <section class="panel">
        {mode === 'daily' ? (
          <p class="note">
            {daily === undefined
              ? '4×4 board, 2 minutes. Your first score today is the one that counts.'
              : `Today's score: ${daily}. Playing again is just practice.`}
          </p>
        ) : (
          <Choice<GridSize> label="Board" value={saved.size} options={[[4, '4×4'], [5, '5×5'], [6, '6×6']]} onPick={(size) => onChange({ size })} />
        )}
        {mode === 'classic' && (
          <>
            <Choice label="Time" value={saved.seconds} options={TIMERS.map((t) => [t, `${t}s`])} onPick={(seconds) => onChange({ seconds })} />
            <Choice<MinLength> label="Shortest word" value={saved.minLength} options={LENGTHS} onPick={(minLength) => onChange({ minLength })} />
          </>
        )}
        {mode === 'survival' && <p class="note">Start with 30 seconds. Every word you find adds time.</p>}
        {mode !== 'daily' && best !== undefined && <p class="note">Your best: {best}</p>}
      </section>

      <p class="note how">Drag across touching letters to spell words, or tap them one by one and tap the last letter again.</p>

      {status === 'error' ? (
        <button class="primary" onClick={onRetry}>Couldn't load words. Retry</button>
      ) : (
        <button class="primary" disabled={status !== 'ready'} onClick={onPlay}>
          {status === 'ready' ? 'Play' : 'Loading words…'}
        </button>
      )}
    </main>
  );
}
