import { useEffect, useState } from 'preact/hooks';
import { findPath } from '../core/board';
import { wordPoints } from '../core/rules';
import type { RoundConfig, RoundResult } from '../core/types';
import { BoardView } from './BoardView';
import { confetti } from './fx';
import { postScore } from './leaderboard/api';
import { sfx } from './sound';

/** Present only when a leaderboard server is set up. */
interface LeaderboardLink {
  name: string;
  on: boolean;
  /** Called with the name chosen when joining. */
  onJoin: (name: string) => void;
  onOpen: (config: RoundConfig) => void;
}

type Post = { state: 'idle' } | { state: 'posting' } | { state: 'failed' } | { state: 'done'; rank: number; total: number };

interface Props {
  leaderboard?: LeaderboardLink;
  result: RoundResult;
  common: Set<string>;
  newBest: boolean;
  scene: string;
  onAgain: () => void;
  onHome: () => void;
}

const PAGE = 120;
const byLength = (a: string, b: string) => b.length - a.length || a.localeCompare(b);

/** Counts the words one at a time, shortest first, like a party-night reveal. */
function Tally({ result, scene, onDone }: { result: RoundResult; scene: string; onDone: () => void }) {
  const { board, found } = result;
  const [queue] = useState(() => found.map((w) => w.word).sort(byLength).reverse());
  const [counted, setCounted] = useState(0);
  const step = Math.min(900, Math.max(220, 9000 / queue.length));

  useEffect(() => {
    const done = counted === queue.length;
    const id = setTimeout(
      () => {
        if (done) return onDone();
        sfx.tile(Math.min(12, queue[counted].length * 2));
        setCounted(counted + 1);
      },
      done ? 1100 : step,
    );
    return () => clearTimeout(id);
  }, [counted]);

  const word = queue[counted - 1];
  const score = queue.slice(0, counted).reduce((sum, w) => sum + wordPoints(w), 0);

  return (
    <main class={`screen results tally scene-${scene}`}>
      <div class="rules">
        <p><span>3-letter words</span><b>1 point</b></p>
        <p><span>Each extra letter</span><b>+1 point</b></p>
      </div>

      <div class="tally-stage">
        <BoardView board={board} path={(word && findPath(board, word)) || []} />
        <div class="meter">
          <div class="track"><i style={{ height: `${(counted * 100) / queue.length}%` }} /></div>
          <dl>
            <div><dt>Total words</dt><dd>{queue.length}</dd></div>
            <div><dt>Counted</dt><dd>{counted}</dd></div>
          </dl>
        </div>
      </div>

      <div class="tally-word">
        {word && (
          <>
            <span class="bubble" key={word}>{word}</span>
            <b key={counted}>+{wordPoints(word)}</b>
          </>
        )}
      </div>

      <div class="podium">
        <strong>{score}</strong>
        points
      </div>

      <button class="secondary" onClick={onDone}>Skip</button>
    </main>
  );
}

function Summary({ result, common, newBest, scene, leaderboard: lb, onAgain, onHome }: Props) {
  const { board, solutions, found, score } = result;
  const mine = found.map((w) => w.word).sort(byLength);
  const have = new Set(mine);
  const missed = solutions.filter((w) => !have.has(w));

  const [tab, setTab] = useState<'found' | 'missed'>(mine.length ? 'found' : 'missed');
  const [everyWord, setEveryWord] = useState(false);
  const [limit, setLimit] = useState(PAGE);
  const [picked, setPicked] = useState<string>(mine[0] ?? '');

  const [post, setPost] = useState<Post>({ state: 'idle' });
  const [joining, setJoining] = useState(false);
  const [draft, setDraft] = useState(lb?.name ?? '');

  const send = (name: string) => {
    setPost({ state: 'posting' });
    postScore(result, name).then(
      (view) => setPost({ state: 'done', rank: view.you?.rank ?? 0, total: view.total }),
      () => setPost({ state: 'failed' }),
    );
  };

  useEffect(() => {
    if (score > 0) confetti(newBest ? 120 : 60);
    if (lb?.on && lb.name && score > 0) send(lb.name);
  }, []);

  const list = tab === 'found' ? mine : everyWord ? missed : missed.filter((w) => common.has(w));
  const path = (picked && findPath(board, picked)) || [];
  const show = (next: 'found' | 'missed') => {
    setTab(next);
    setLimit(PAGE);
  };

  return (
    <main class={`screen results scene-${scene}`}>
      <header class="banner">
        {score > 0 && <div class="stars" aria-hidden="true">★★★</div>}
        <h2>{newBest ? 'New best!' : score > 0 ? 'Nice round!' : "Time's up!"}</h2>
      </header>

      <div class="summary">
        <div class="podium">
          <strong>{score}</strong>
          {found.length} of {solutions.length} words
          {lb && score > 0 && (
            <button class="board-note" onClick={() => (lb.on && lb.name ? lb.onOpen(result.config) : setJoining(true))}>
              {post.state === 'posting' ? 'Posting…' : post.state === 'done' ? `#${post.rank} of ${post.total} 🏆` : post.state === 'failed' ? 'Leaderboard offline' : 'Join leaderboard 🏆'}
            </button>
          )}
        </div>
        <BoardView board={board} path={path} />
      </div>

      {mine[0] && (
        <button class="longest" onClick={() => setPicked(mine[0])}>
          <small>Longest word</small>
          <span>{mine[0]}</span>
          <span>+{wordPoints(mine[0])}</span>
        </button>
      )}

      <section class="panel words">
        <div class="segments">
          <button class={tab === 'found' ? 'on' : ''} onClick={() => show('found')}>Your words ({mine.length})</button>
          <button class={tab === 'missed' ? 'on' : ''} onClick={() => show('missed')}>Missed ({missed.length})</button>
        </div>
        <div class="list">
          {list.slice(0, limit).map((word) => (
            <button key={word} class={`chip ${word === picked ? 'on' : ''}`} onClick={() => setPicked(word)}>
              {word} <b>{wordPoints(word)}</b>
            </button>
          ))}
          {list.length === 0 && <p class="note">No words here.</p>}
          {list.length > limit && <button class="link" onClick={() => setLimit(limit + PAGE)}>Show more</button>}
          {tab === 'missed' && (
            <button class="link" onClick={() => setEveryWord(!everyWord)}>
              {everyWord ? 'Show everyday words only' : 'Include less common words'}
            </button>
          )}
        </div>
      </section>

      <footer class="actions">
        <button class="secondary" onClick={onHome}>Menu</button>
        <button class="primary" onClick={onAgain}>Play again</button>
      </footer>

      {joining && lb && (
        <div class="overlay paused">
          <h2>Join the leaderboard</h2>
          <p class="note">Your name and score are posted for everyone who plays. You can turn this off on the leaderboard screen.</p>
          <input class="text-input" value={draft} maxLength={14} placeholder="Your name" autoComplete="nickname" onInput={(e) => setDraft(e.currentTarget.value)} />
          <button
            class="primary"
            disabled={!draft.trim()}
            onClick={() => {
              const name = draft.trim();
              lb.onJoin(name);
              setJoining(false);
              send(name);
            }}
          >
            Post my score
          </button>
          <button class="secondary" onClick={() => setJoining(false)}>Not now</button>
        </div>
      )}
    </main>
  );
}

export function Results(props: Props) {
  const [counting, setCounting] = useState(props.result.found.length > 0);
  return counting ? <Tally result={props.result} scene={props.scene} onDone={() => setCounting(false)} /> : <Summary {...props} />;
}
