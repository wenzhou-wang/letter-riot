/** Countdown pill whose white outline drains as time runs out. */
export function TimerPill({ seconds, fraction }: { seconds: number; fraction: number }) {
  const state = seconds === 0 ? 'done' : seconds <= 10 ? 'urgent' : '';
  return (
    <div class={`timer ${state}`} role="timer">
      <svg class="ring" viewBox="0 0 148 50">
        <rect class="body" x="0" y="0" width="148" height="50" rx="25" />
        <rect
          class="progress"
          x="3"
          y="3"
          width="142"
          height="44"
          rx="22"
          pathLength="100"
          stroke-dasharray="100"
          stroke-dashoffset={100 - 100 * Math.min(1, Math.max(0, fraction))}
          style={{ visibility: fraction > 0 ? 'visible' : 'hidden' }}
        />
      </svg>
      <svg class="hourglass" viewBox="0 0 18 26" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round">
        <path d="M2 2h14M2 24h14M4 2c0 7 3 8 5 11-2 3-5 4-5 11M14 2c0 7-3 8-5 11 2 3 5 4 5 11" />
        <path d="M6 22l3-4 3 4z" fill="currentColor" />
      </svg>
      <span>
        {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}
      </span>
    </div>
  );
}
