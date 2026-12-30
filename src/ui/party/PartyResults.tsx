import { useEffect, useMemo, useState } from 'preact/hooks';
import { findPath } from '../../core/board';
import { byLength as lengthStats } from '../../core/stats';
import type { RoomView, Standing } from '../../core/party';
import { wordPoints } from '../../core/rules';
import type { Board, RoundConfig, RoundResult } from '../../core/types';
import { BoardView } from '../BoardView';
import { confetti } from '../fx';
import { LengthGroups } from '../LengthGroups';
import { useScorePost, type LeaderboardLink } from '../leaderboard/useScorePost';
import { sfx } from '../sound';
import { Avatar, playerColor } from './Avatar';
import { LeaveConfirm } from './LeaveConfirm';
import { ReactionCorner, Reactions } from './Reactions';
import { Wins } from './Wins';

interface Props {
  view: RoomView;
  results: Standing[];
  board: Board;
  config: RoundConfig;
  leaderboard?: LeaderboardLink;
  solutions: string[];
  common: Set<string>;
  onAgain: () => void;
  onSettings: () => void;
  onReact: (emoji: string) => void;
  onLeave: () => void;
}

const PAGE = 120;
const byLength = (a: string, b: string) => b.length - a.length || a.localeCompare(b);

/** What the shared TV would show: every word, who found it, and the scores climbing. */
function Tally({ results, board, you, onReact, onDone }: { results: Standing[]; board: Board; you: number; onReact: (emoji: string) => void; onDone: () => void }) {
  const queue = useMemo(() => {
    const words = new Map<string, { id: number; name: string; points: number; unique: boolean }[]>();
    for (const { id, name, words: mine } of results) {
      for (const { word, points, unique } of mine) {
        words.set(word, [...(words.get(word) ?? []), { id, name, points, unique }]);
      }
    }
    // Shortest first, building up to the longest.
    return [...words].sort(([a], [b]) => byLength(b, a));
  }, [results]);

  const [counted, setCounted] = useState(0);
  const step = Math.min(900, Math.max(160, 15000 / queue.length));

  useEffect(() => {
    const done = counted === queue.length;
    const id = setTimeout(
      () => {
        if (done) return onDone();
        sfx.tile(Math.min(12, queue[counted][0].length * 2));
        setCounted(counted + 1);
      },
      done ? 1600 : step,
    );
    return () => clearTimeout(id);
  }, [counted]);

  const [word, finders] = queue[counted - 1] ?? ['', []];
  const running = new Map<number, number>();
  for (const [, list] of queue.slice(0, counted)) {
    for (const f of list) running.set(f.id, (running.get(f.id) ?? 0) + f.points);
  }
  const top = Math.max(1, results[0].score);

  return (
    <main class="screen results tally party-tally">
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
            <b key={counted}>+{finders[0].points}</b>
          </>
        )}
      </div>
      <p class={`finders ${finders[0]?.unique ? 'unique' : ''}`}>
        {finders[0]?.unique ? `Only ${finders[0].name}! Double points` : finders.map((f) => f.name).join(', ')}
      </p>

      <section class={`scores ${results.length > 5 ? 'many' : ''}`}>
        {[...results].sort((a, b) => a.id - b.id).map((p) => (
          <div class={`score-row ${finders.some((f) => f.id === p.id) ? 'hit' : ''}`} key={p.id}>
            <Avatar id={p.id} name={p.name} />
            <div class="bar">
              <i style={{ width: `${((running.get(p.id) ?? 0) * 100) / top}%`, background: playerColor(p.id) }} />
              <span>{p.name}{p.id === you && ' (you)'}</span>
            </div>
            <strong>{running.get(p.id) ?? 0}</strong>
          </div>
        ))}
      </section>

      {results.length > 1 && <Reactions onReact={onReact} />}
      <button class="secondary" onClick={onDone}>Skip</button>
    </main>
  );
}

type Posting = ReturnType<typeof useScorePost> & { score: number };

function Standings({ view, results, board, solutions, common, onAgain, onSettings, onReact, onLeave, score, badge, prompt }: Props & Posting) {
  const mine = results.find((p) => p.id === view.you);
  const [selected, setSelected] = useState(mine?.id ?? results[0].id);
  const [tab, setTab] = useState<'player' | 'missed'>('player');
  const [limit, setLimit] = useState(PAGE);
  const [picked, setPicked] = useState('');
  const [leaving, setLeaving] = useState(false);

  const best = results[0].score;
  const winners = results.filter((p) => p.score === best);
  const won = best > 0 && winners.some((p) => p.id === view.you);

  useEffect(() => {
    if (won) {
      confetti(120);
      sfx.win();
    }
  }, []);

  const everyone = useMemo(() => new Set(results.flatMap((p) => p.words.map((w) => w.word))), [results]);
  const missed = useMemo(() => solutions.filter((w) => !everyone.has(w) && common.has(w)).sort(byLength), [everyone, solutions, common]);
  // Progress by word length: what the group found together, and what the selected player found.
  const together = useMemo(() => lengthStats(solutions, everyone), [everyone, solutions]);

  const player = results.find((p) => p.id === selected) ?? results[0];
  const theirs = useMemo(() => lengthStats(solutions, new Set(player.words.map((w) => w.word))), [solutions, player]);
  const host = view.players.find((p) => p.host);
  const wins = new Map(view.players.map((p) => [p.id, p.wins ?? 0]));
  // Once anyone has a win, every row shows its tally, so the running score reads at a glance.
  const series = view.players.some((p) => p.wins > 0);
  const title =
    best === 0 ? "Time's up!" : winners.length > 1 ? "It's a tie!" : won ? 'You win!' : `${winners[0].name} wins!`;
  const show = (next: 'player' | 'missed') => {
    setTab(next);
    setLimit(PAGE);
  };

  return (
    <main class="screen results party-results">
      <header class="banner">
        {best > 0 && <div class="stars" aria-hidden="true">★★★</div>}
        <h2>{title}</h2>
      </header>
      {view.players.length > 1 && <ReactionCorner onReact={onReact} />}

      <div class="summary">
        {badge && (
          <div class="podium">
            <strong>{score}</strong>
            without doubles
            {badge}
          </div>
        )}
        <BoardView board={board} path={(picked && findPath(board, picked)) || []} />
      </div>

      <section class="ranking">
        {results.map((p) => (
          <button
            key={p.id}
            class={`rank ${p.id === player.id && tab === 'player' ? 'on' : ''}`}
            onClick={() => {
              setSelected(p.id);
              show('player');
            }}
          >
            {/* Equal scores share a place. */}
            <b>{results.findIndex((other) => other.score === p.score) + 1}</b>
            <Avatar id={p.id} name={p.name} />
            <span>
              {p.name}{p.id === view.you && ' (you)'}
              <small>
                {p.words.length} {p.words.length === 1 ? 'word' : 'words'} · {p.words.filter((w) => w.unique).length} unique
                {series && wins.has(p.id) && <> · <Wins count={wins.get(p.id)!} /></>}
              </small>
            </span>
            <strong>{p.score}</strong>
          </button>
        ))}
      </section>

      <section class="panel words">
        <div class="segments">
          <button class={tab === 'player' ? 'on' : ''} onClick={() => show('player')}>
            {player.id === view.you ? 'Your words' : `${player.name}'s words`}
          </button>
          <button class={tab === 'missed' ? 'on' : ''} onClick={() => show('missed')}>Nobody found ({missed.length})</button>
        </div>
        <div class="list">
          {tab === 'player' ? (
            <LengthGroups
              stats={theirs}
              items={player.words}
              limit={limit}
              showEmpty
              chip={(w) => (
                <button key={w.word} class={`chip ${w.unique ? 'unique' : ''} ${w.word === picked ? 'on' : ''}`} onClick={() => setPicked(w.word)}>
                  {w.word} <b>{w.points}</b>
                </button>
              )}
            />
          ) : (
            <LengthGroups
              stats={together}
              items={missed.map((word) => ({ word }))}
              limit={limit}
              showEmpty={false}
              chip={({ word }) => (
                <button key={word} class={`chip ${word === picked ? 'on' : ''}`} onClick={() => setPicked(word)}>{word}</button>
              )}
            />
          )}
          {(tab === 'player' ? player.words : missed).length === 0 && (tab === 'missed' || together.length === 0) && <p class="note">No words here.</p>}
          {(tab === 'player' ? player.words : missed).length > limit && (
            <button class="link" onClick={() => setLimit(limit + PAGE)}>Show more</button>
          )}
        </div>
      </section>

      <footer class="actions">
        <button class="secondary" onClick={() => setLeaving(true)}>Leave</button>
        {host?.id === view.you ? (
          <>
            <button class="secondary" onClick={onSettings}>Settings</button>
            <button class="primary" onClick={onAgain}>Play again</button>
          </>
        ) : (
          <button class="primary wait" disabled>Waiting for {host?.name ?? 'the host'}…</button>
        )}
      </footer>

      {leaving && <LeaveConfirm onStay={() => setLeaving(false)} onLeave={onLeave} />}

      {prompt}
    </main>
  );
}

export function PartyResults(props: Props) {
  const [counting, setCounting] = useState(() => props.results.some((p) => p.words.length > 0));

  // The leaderboard compares with solo rounds, so it leaves out the double points.
  const found = (props.results.find((p) => p.id === props.view.you)?.words ?? []).map(({ word }) => ({ word, points: wordPoints(word) }));
  const own: RoundResult = { config: props.config, board: props.board, solutions: props.solutions, found, score: found.reduce((sum, w) => sum + w.points, 0) };
  // Posted here, not on the standings, so it isn't lost if the next round starts during the count.
  const posting = useScorePost(own, props.leaderboard);
  // Don't leave the leaderboard covering the next round.
  useEffect(() => () => props.leaderboard?.onClose(), []);

  return counting ? (
    <Tally results={props.results} board={props.board} you={props.view.you} onReact={props.onReact} onDone={() => setCounting(false)} />
  ) : (
    <Standings {...props} {...posting} score={own.score} />
  );
}
