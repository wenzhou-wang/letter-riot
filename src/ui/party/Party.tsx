import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { REACTION_GAP_MS, type RoomSettings, type RoomView } from '../../core/party';
import { makeBoard } from '../../core/rules';
import type { Board } from '../../core/types';
import { solve } from '../../core/solver';
import { BoardView } from '../BoardView';
import { floatReaction } from '../fx';
import { Game } from '../Game';
import { sfx, unlockAudio } from '../sound';
import type { LeaderboardLink } from '../leaderboard/useScorePost';
import type { Saved } from '../storage';
import { useWakeLock } from '../wakeLock';
import type { WordData } from '../words';
import { playerColor } from './Avatar';
import { codeFromHash, newCode, playerKey, SERVER_URL } from './config';
import { connect, type Link, type LinkStatus } from './connection';
import { Lobby } from './Lobby';
import { PartyResults } from './PartyResults';


/** Between your clock ending and the results: usually a second or two, so no way out unless it drags on. */
function Collecting({ board, onLeave }: { board: Board; onLeave: () => void }) {
  const [stuck, setStuck] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setStuck(true), 10000);
    return () => clearTimeout(id);
  }, []);
  return (
    <main class="screen results waiting-room">
      <span class="bubble">Time's up!</span>
      <BoardView board={board} path={[]} />
      <p class="note">Collecting everyone's words…</p>
      {stuck && <button class="secondary" onClick={onLeave}>Leave</button>}
    </main>
  );
}

interface Props {
  saved: Saved;
  words: WordData | null;
  leaderboard?: LeaderboardLink;
  onChange: (patch: Partial<Saved>) => void;
  onExit: () => void;
}

interface Snapshot {
  view: RoomView;
  /** Round deadlines on this phone's clock. */
  startsAt: number;
  endsAt: number;
}

export function Party({ saved, words, leaderboard, onChange, onExit }: Props) {
  const [invite] = useState(codeFromHash);
  const [name, setName] = useState(saved.name);
  /** Null until the code box is touched, so that an invite's code can be erased. */
  const [typed, setTyped] = useState<string | null>(null);
  // An invite link joins by itself when this phone already knows the player's name.
  const [session, setSession] = useState<{ code: string; create: boolean; name: string } | null>(() =>
    invite && saved.name.trim() ? { code: invite, create: false, name: saved.name.trim() } : null,
  );
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [status, setStatus] = useState<LinkStatus>('open');
  const [error, setError] = useState('');
  const [finished, setFinished] = useState(0);
  /** The host is changing options between rounds. */
  const [editing, setEditing] = useState(false);

  const link = useRef<Link | null>(null);
  /** This round's words, kept here so they survive a dropped connection. */
  const mine = useRef({ round: 0, words: new Set<string>(), done: false });
  /** The newest view, for reactions, which arrive outside of a render. */
  const latest = useRef<RoomView | null>(null);
  const reactedAt = useRef(0);

  const showReaction = (id: number, emoji: string) => {
    const room = latest.current;
    const from = room?.players.find((p) => p.id === id);
    if (!room || !from || room.phase === 'playing') return;
    if (floatReaction(emoji, id === room.you ? 'You' : from.name, playerColor(id))) sfx.react();
  };

  useEffect(() => {
    if (!session) return;
    // Round numbers start over in every room, so nothing from an earlier one may carry across.
    mine.current = { round: 0, words: new Set(), done: false };
    setFinished(0);
    setEditing(false);
    let create = session.create;
    link.current = connect(
      `${SERVER_URL}/room/${session.code}`,
      () => ({ type: 'join', key: playerKey(), name: session.name, create, settings: { size: saved.size, seconds: saved.seconds, minLength: saved.minLength }, reactions: true }),
      {
        status: setStatus,
        message: (message) => {
          if (message.type === 'error') {
            setError(message.message);
            setSession(null);
            return;
          }
          if (message.type === 'reaction') {
            showReaction(message.id, message.emoji);
            return;
          }
          create = false;
          latest.current = message;
          history.replaceState(null, '', `#room=${session.code}`);
          const { round, phase } = message;
          if (round) {
            if (mine.current.round !== round.number) {
              mine.current = { round: round.number, words: new Set(round.yourWords), done: false };
              setEditing(false);
            }
            const onServer = new Set(round.yourWords);
            round.yourWords.forEach((w) => mine.current.words.add(w));
            const unsent = [...mine.current.words].filter((w) => !onServer.has(w));
            if (phase === 'playing' && (unsent.length || mine.current.done)) {
              link.current?.send({ type: 'words', round: round.number, words: unsent, done: mine.current.done });
            }
          }
          const now = Date.now();
          setSnapshot({ view: message, startsAt: now + (round?.startsIn ?? 0), endsAt: now + (round?.endsIn ?? 0) });
        },
      },
    );
    return () => {
      link.current?.close();
      link.current = null;
      setSnapshot(null);
    };
  }, [session]);

  // Friends are waiting on this phone, so it must not lock while it is in a room.
  useWakeLock(!!session && status !== 'replaced');

  const view = snapshot?.view;
  const round = view?.round;
  // The room's options, not this phone's: whoever hosts next keeps them.
  const options: RoomSettings = view?.settings ?? { size: saved.size, seconds: saved.seconds, minLength: saved.minLength };
  const solutions = useMemo(
    () => (round && words ? solve(round.board, words.dict, round.minLength) : []),
    [round?.number, session, words],
  );

  const enter = (code: string, create: boolean) => {
    unlockAudio();
    const display = name.trim();
    onChange({ name: display });
    setError('');
    setStatus('open');
    setSession({ code, create, name: display });
  };

  const react = (emoji: string) => {
    // Shown here at once, so don't show what the others won't get.
    if (status !== 'open' || Date.now() - reactedAt.current < REACTION_GAP_MS) return;
    reactedAt.current = Date.now();
    link.current?.send({ type: 'react', emoji });
    if (latest.current) showReaction(latest.current.you, emoji);
  };

  const leave = () => {
    link.current?.send({ type: 'leave' });
    history.replaceState(null, '', location.pathname + location.search);
    onExit();
  };

  const changeOptions = (patch: Partial<RoomSettings>) => {
    link.current?.send({ type: 'settings', settings: patch });
    // Also what this phone offers the next time it opens a room.
    onChange(patch);
  };

  const start = () => {
    if (!words) return;
    unlockAudio();
    const { size, seconds, minLength } = options;
    const config = { mode: 'classic' as const, size, seconds, minLength, seed: `${Date.now()}-${Math.random()}` };
    const { board } = makeBoard(config, words.dict, words.common);
    link.current?.send({ type: 'start', round: { board, seconds, minLength } });
  };

  const screen = () => {
    if (status === 'replaced') {
      return (
        <main class="screen home entry">
          <p class="panel note">This room is now open in another tab.</p>
          <button class="primary" onClick={onExit}>Back to menu</button>
        </main>
      );
    }
    if (session && (!snapshot || !view || !words)) {
      return (
        <main class="screen home entry">
          <button class="round-button back" onClick={leave} aria-label="Back">✕</button>
          <h2>{session.create ? 'Opening your room' : `Joining room ${session.code}`}</h2>
          <p class="note" role="status">
            {status === 'lost' ? "Can't reach the server. Retrying…" : snapshot && !words ? 'Loading words…' : 'Connecting…'}
          </p>
        </main>
      );
    }
    if (!session || !snapshot || !view || !words) {
      const code = typed ?? invite;
      const ready = !!words && !!name.trim();
      return (
        <main class="screen home entry">
          <button class="round-button back" onClick={leave} aria-label="Back">✕</button>
          <h2>Play with friends</h2>
          <section class="panel">
            <label class="choice">
              <span>Your name</span>
              <input
                value={name}
                maxLength={14}
                autoComplete="nickname"
                enterKeyHint="done"
                autoFocus={!!invite && !name}
                onInput={(e) => setName(e.currentTarget.value)}
                onKeyDown={(e) => e.key === 'Enter' && ready && code.length === 4 && enter(code, false)}
              />
            </label>
          </section>
          <section class="panel">
            <label class="choice">
              <span>Room code</span>
              <input
                class="code-input"
                value={code}
                maxLength={4}
                autoCapitalize="characters"
                autoComplete="off"
                spellcheck={false}
                onInput={(e) => setTyped(e.currentTarget.value.toUpperCase().replace(/[^A-Z]/g, ''))}
              />
            </label>
            <button class="primary" disabled={!ready || code.length !== 4} onClick={() => enter(code, false)}>Join room</button>
          </section>
          <button class="secondary" disabled={!ready} onClick={() => enter(newCode(), true)}>Create a new room</button>
          <p class="note" role="status">
            {error || (!words ? 'Loading words…' : '')}
          </p>
        </main>
      );
    }


    if (view.phase === 'lobby' || !round || (view.phase === 'results' && editing)) {
      return <Lobby code={session.code} view={view} settings={options} ready={!!words} onSettings={changeOptions} onStart={start} onReact={react} onLeave={leave} onRemove={(id) => link.current?.send({ type: 'remove', id })} />;
    }
    const config = { mode: 'classic' as const, size: round.board.size, seconds: round.seconds, minLength: round.minLength, seed: `${session.code}-${round.number}` };
    if (view.phase === 'results' && view.results?.length) {
      return (
        <PartyResults
          key={round.number}
          view={view}
          results={view.results}
          board={round.board}
          config={config}
          leaderboard={leaderboard}
          solutions={solutions}
          common={words.common}
          onAgain={start}
          onSettings={() => setEditing(true)}
          onReact={react}
          onLeave={leave}
        />
      );
    }
    if (finished === round.number && mine.current.done) {
      return (
        <Collecting board={round.board} onLeave={leave} />
      );
    }
    return (
      <Game
        key={config.seed}
        round={{ config, board: round.board, solutions }}
        dict={words.dict}
        live={{
          startsAt: snapshot.startsAt,
          endsAt: snapshot.endsAt,
          words: [...mine.current.words],
          onWord: (word) => {
            mine.current.words.add(word);
            link.current?.send({ type: 'words', round: round.number, words: [word] });
          },
        }}
        onFinish={() => {
          mine.current.done = true;
          setFinished(round.number);
          link.current?.send({ type: 'words', round: round.number, words: [...mine.current.words], done: true });
        }}
        onQuit={leave}
      />
    );
  };

  return (
    <>
      {screen()}
      {session && snapshot && status === 'lost' && <div class="reconnecting" role="status">Reconnecting…</div>}
    </>
  );
}
