import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { RoomView } from '../../core/party';
import { makeBoard } from '../../core/rules';
import { solve } from '../../core/solver';
import { BoardView } from '../BoardView';
import { Game } from '../Game';
import { unlockAudio } from '../sound';
import type { LeaderboardLink } from '../leaderboard/useScorePost';
import type { Saved } from '../storage';
import type { WordData } from '../words';
import { codeFromHash, newCode, playerKey, SERVER_URL } from './config';
import { connect, type Link, type LinkStatus } from './connection';
import { Lobby } from './Lobby';
import { PartyResults } from './PartyResults';

const SCENES = ['blue', 'pink', 'sunset'] as const;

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
  const [typed, setTyped] = useState('');
  const [session, setSession] = useState<{ code: string; create: boolean; name: string } | null>(null);
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [status, setStatus] = useState<LinkStatus>('open');
  const [error, setError] = useState('');
  const [finished, setFinished] = useState(0);
  const [settings, setSettings] = useState(false);

  const link = useRef<Link | null>(null);
  /** This round's words, kept here so they survive a dropped connection. */
  const mine = useRef({ round: 0, words: new Set<string>(), done: false });

  useEffect(() => {
    if (!session) return;
    let create = session.create;
    link.current = connect(
      `${SERVER_URL}/room/${session.code}`,
      () => ({ type: 'join', key: playerKey(), name: session.name, create }),
      {
        status: setStatus,
        message: (message) => {
          if (message.type === 'error') {
            setError(message.message);
            setSession(null);
            return;
          }
          create = false;
          history.replaceState(null, '', `#room=${session.code}`);
          const { round, phase } = message;
          if (round) {
            if (mine.current.round !== round.number) {
              mine.current = { round: round.number, words: new Set(round.yourWords), done: false };
              setSettings(false);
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

  const view = snapshot?.view;
  const round = view?.round;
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

  const leave = () => {
    link.current?.send({ type: 'leave' });
    history.replaceState(null, '', location.pathname + location.search);
    onExit();
  };

  const start = () => {
    if (!words) return;
    unlockAudio();
    const { size, seconds, minLength } = saved;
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
    if (!session || !snapshot || !view || !words) {
      const ready = !!words && !!name.trim() && !session;
      const code = typed || invite;
      return (
        <main class="screen home entry">
          <button class="round-button back" onClick={leave} aria-label="Back">✕</button>
          <h2>Play with friends</h2>
          <section class="panel">
            <label class="choice">
              <span>Your name</span>
              <input value={name} maxLength={14} autoComplete="nickname" enterKeyHint="done" onInput={(e) => setName(e.currentTarget.value)} />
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
            {session ? (status === 'lost' ? "Can't reach the server. Retrying…" : 'Connecting…') : error || (!words ? 'Loading words…' : '')}
          </p>
        </main>
      );
    }

    const scene = SCENES[Math.max(0, (round?.number ?? 1) - 1) % SCENES.length];

    if (view.phase === 'lobby' || !round || (view.phase === 'results' && settings)) {
      return <Lobby code={session.code} view={view} saved={saved} ready={!!words} onChange={onChange} onStart={start} onLeave={leave} />;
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
          scene={scene}
          onAgain={start}
          onSettings={() => setSettings(true)}
          onLeave={leave}
        />
      );
    }
    if (finished === round.number && mine.current.done) {
      return (
        <main class={`screen results waiting-room scene-${scene}`}>
          <span class="bubble">Time's up!</span>
          <BoardView board={round.board} path={[]} />
          <p class="note">Collecting everyone's words…</p>
          <button class="secondary" onClick={leave}>Leave</button>
        </main>
      );
    }
    return (
      <Game
        key={config.seed}
        round={{ config, board: round.board, solutions }}
        dict={words.dict}
        scene={scene}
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
