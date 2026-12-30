import type { ComponentChildren } from 'preact';
import { useEffect, useMemo, useState } from 'preact/hooks';
import { findPath } from '../core/board';
import type { Rival } from '../core/challenge';
import { wordPoints } from '../core/rules';
import { byLength as lengthStats } from '../core/stats';
import type { RoundResult } from '../core/types';
import { BoardView } from './BoardView';
import { verdictOn, Versus } from './Challenge';
import { confetti } from './fx';
import { LengthGroups } from './LengthGroups';
import { useScorePost, type LeaderboardLink } from './leaderboard/useScorePost';
import { sfx } from './sound';

interface Props {
  leaderboard?: LeaderboardLink;
  result: RoundResult;
  /** Whose challenge this round answered. */
  rival?: Rival;
  /** The button that sends this board to a friend. */
  challenge?: ComponentChildren;
  common: Set<string>;
  newBest: boolean;
  onAgain: () => void;
  onHome: () => void;
}

const PAGE = 120;
const byLength = (a: string, b: string) => b.length - a.length || a.localeCompare(b);

/** Counts the words one at a time, shortest first, like a party-night reveal. */
function Tally({ result, onDone }: { result: RoundResult; onDone: () => void }) {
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
    <main class="screen results tally">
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

function Summary({ result, rival, challenge, common, newBest, leaderboard: lb, onAgain, onHome }: Props) {
  const { board, solutions, found, score } = result;
  const mine = found.map((w) => w.word).sort(byLength);
  const have = new Set(mine);
  const missed = solutions.filter((w) => !have.has(w));
  const stats = useMemo(() => lengthStats(solutions, have), []);

  const [tab, setTab] = useState<'found' | 'missed'>(mine.length ? 'found' : 'missed');
  const [everyWord, setEveryWord] = useState(false);
  const [limit, setLimit] = useState(PAGE);
  const [picked, setPicked] = useState<string>(mine[0] ?? '');

  const { badge, prompt } = useScorePost(result, lb);

  useEffect(() => {
    const won = rival ? score > rival.score : newBest;
    if (score > 0 && (won || !rival)) confetti(won ? 120 : 60);
    if (won) sfx.win();
  }, []);

  const list = tab === 'found' ? mine : everyWord ? missed : missed.filter((w) => common.has(w));
  const path = (picked && findPath(board, picked)) || [];
  const show = (next: 'found' | 'missed') => {
    setTab(next);
    setLimit(PAGE);
  };

  return (
    <main class="screen results">
      <header class="banner">
        {score > 0 && <div class="stars" aria-hidden="true">★★★</div>}
        <h2>{rival ? verdictOn(score, rival) : newBest ? 'New best!' : score > 0 ? 'Nice round!' : "Time's up!"}</h2>
      </header>

      <div class="summary">
        <div class="podium">
          <strong>{score}</strong>
          {found.length} of {solutions.length} words
          {badge}
        </div>
        <BoardView board={board} path={path} />
      </div>

      {rival && <Versus score={score} rival={rival} />}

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
          <LengthGroups
            stats={stats}
            items={list.map((word) => ({ word }))}
            limit={limit}
            showEmpty={tab === 'found'}
            chip={({ word }) => (
              <button key={word} class={`chip ${word === picked ? 'on' : ''}`} onClick={() => setPicked(word)}>
                {word} <b>{wordPoints(word)}</b>
              </button>
            )}
          />
          {list.length === 0 && (tab === 'missed' || stats.length === 0) && <p class="note">No words here.</p>}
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
        {challenge}
        <button class="primary" onClick={onAgain}>Play again</button>
      </footer>

      {prompt}
    </main>
  );
}

export function Results(props: Props) {
  const [counting, setCounting] = useState(props.result.found.length > 0);
  return counting ? <Tally result={props.result} onDone={() => setCounting(false)} /> : <Summary {...props} />;
}
