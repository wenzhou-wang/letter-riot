import { useState } from 'preact/hooks';
import { boardLetters, dailyDate, encodeChallenge, type Challenge, type Rival } from '../core/challenge';
import { share } from './share';
import { today, type Saved } from './storage';

const HASH = '#beat=';

/** The challenge this page was opened with: null for a broken link, undefined when there is none. */
export const codeFromLink = (): string | undefined =>
  location.hash.startsWith(HASH) ? location.hash.slice(HASH.length) : undefined;

export const clearLink = (): void => {
  if (codeFromLink() !== undefined) history.replaceState(null, '', location.pathname + location.search);
};

const challengeLink = (challenge: Challenge): string => `${location.origin}${location.pathname}${HASH}${encodeChallenge(challenge)}`;

export const who = (rival: Rival, start = false): string => rival.name || (start ? 'Your friend' : 'your friend');

/** Someone in another time zone may be a day ahead or behind. */
export const isCurrentDaily = (challenge: Pick<Challenge, 'config'>): boolean =>
  Math.abs(Date.parse(dailyDate(challenge.config)) - Date.parse(today())) <= 24 * 60 * 60 * 1000;

/** This phone's first score on the board: null if it was seen but never finished, undefined if it is new. */
export const firstScore = (saved: Saved, { config, board }: Pick<Challenge, 'config' | 'board'>): number | null | undefined =>
  saved.daily[dailyDate(config)] ?? saved.seen[boardLetters(board)];

export function verdictOn(score: number, rival: Rival): string {
  if (score === rival.score) return "It's a tie!";
  return score > rival.score ? `You beat ${who(rival)}!` : `${who(rival, true)} wins!`;
}

export function Versus({ score, rival }: { score: number; rival: Rival }) {
  return (
    <div class="versus">
      <p class={score >= rival.score ? 'ahead' : ''}><span>You</span><strong>{score}</strong></p>
      <p class={rival.score >= score ? 'ahead' : ''}><strong>{rival.score}</strong><span>{who(rival, true)}</span></p>
    </div>
  );
}

/** Sends a link to this board. The label says "Copied!" where there is no share sheet. */
export function ChallengeButton({ challenge, onSend }: { challenge: Challenge; onSend: () => void }) {
  const [label, setLabel] = useState('Challenge');
  const [link, setLink] = useState('');

  const send = async () => {
    onSend();
    const url = challengeLink(challenge);
    const text = `I got ${challenge.rival.score} points in Letter Riot. Can you beat me?`;
    const outcome = await share(text, url, `${text} ${url}`);
    if (outcome === 'failed') setLink(url);
    if (outcome !== 'copied') return;
    setLabel('Copied!');
    setTimeout(() => setLabel('Challenge'), 2000);
  };

  return (
    <>
      <button class="secondary" onClick={send} aria-label="Challenge a friend">{label}</button>
      {link && (
        <div class="overlay paused" role="dialog" aria-label="Your challenge link">
          <h2>Copy this link</h2>
          <p class="note link-text">{link}</p>
          <button class="primary" onClick={() => setLink('')}>Done</button>
        </div>
      )}
    </>
  );
}

function describe({ config }: Challenge): string {
  if (config.mode === 'daily') {
    const day = new Date(`${dailyDate(config)}T12:00`).toLocaleDateString('en', { month: 'short', day: 'numeric' });
    return `The Daily board of ${day} · ${config.seconds}s`;
  }
  const board = `${config.size}×${config.size} board`;
  if (config.mode === 'survival') return `${board} · Survival: words add time`;
  return `${board} · ${config.seconds}s · words of ${config.minLength}+ letters`;
}

interface Props {
  /** Null when the link is broken. */
  challenge: Challenge | null;
  saved: Saved;
  status: 'loading' | 'ready' | 'error';
  onAccept: (challenge: Challenge) => void;
  onHome: () => void;
  onRetry: () => void;
}

/** What a challenge link opens: who sent it, what to beat, and one button. */
export function ChallengeIntro({ challenge, saved, status, onAccept, onHome, onRetry }: Props) {
  if (!challenge) {
    return (
      <main class="screen home entry">
        <h2>That link doesn't work</h2>
        <p class="note">Part of it may be missing. Ask your friend to send it again.</p>
        <button class="primary" onClick={onHome}>Go to the menu</button>
      </main>
    );
  }

  const { rival } = challenge;
  const mine = firstScore(saved, challenge);
  const own = mine === rival.score && rival.name === saved.name;
  const daily = challenge.config.mode === 'daily' && isCurrentDaily(challenge);
  const title = own ? 'Your challenge' : typeof mine === 'number' ? verdictOn(mine, rival) : `${who(rival, true)} challenges you!`;
  const note = own
    ? 'Send this link to a friend to see if they can beat it.'
    : typeof mine === 'number'
      ? "You've played this board, so another try is just for fun."
      : daily
        ? 'This will count as your Daily score too.'
        : mine === null
          ? "You've already seen this board, so this try stays off the leaderboard."
          : 'You get exactly the same board.';

  return (
    <main class="screen home entry">
      <button class="round-button back" onClick={onHome} aria-label="Back">✕</button>
      <h2>{title}</h2>
      {typeof mine === 'number' && !own ? (
        <Versus score={mine} rival={rival} />
      ) : (
        <div class="podium">
          <strong>{rival.score}</strong>
          points · {rival.words} {rival.words === 1 ? 'word' : 'words'}
        </div>
      )}
      <section class="panel">
        <p class="note">{describe(challenge)}</p>
        <p class="note">{note}</p>
      </section>
      {status === 'error' ? (
        <button class="primary" onClick={onRetry}>Couldn't load words. Retry</button>
      ) : (
        <button class="primary" disabled={status !== 'ready'} onClick={() => onAccept(challenge)}>
          {status !== 'ready' ? 'Loading words…' : typeof mine === 'number' ? 'Try again' : 'Take the challenge'}
        </button>
      )}
    </main>
  );
}
