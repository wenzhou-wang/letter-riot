import { useEffect, useLayoutEffect, useState } from 'preact/hooks';
import { makeBoard } from '../core/rules';
import type { RoundResult } from '../core/types';
import { Game, type Round } from './Game';
import { Home } from './Home';
import { Leaderboard, type Start } from './leaderboard/Leaderboard';
import { codeFromHash, SERVER_URL } from './party/config';
import { Party } from './party/Party';
import { Results } from './Results';
import { setMuted, unlockAudio } from './sound';
import { bestKey, configFor, loadSaved, persist, type Saved } from './storage';
import { loadWords, type WordData } from './words';

const SCENES = ['blue', 'pink', 'sunset'] as const;

type Screen =
  | { name: 'home' }
  | { name: 'party' }
  | { name: 'game'; round: Round }
  | { name: 'results'; result: RoundResult; newBest: boolean };

export function App() {
  const [saved, setSaved] = useState<Saved>(loadSaved);
  const [words, setWords] = useState<WordData | null>(null);
  const [failed, setFailed] = useState(false);
  // An invite link opens straight into the room screen.
  const [screen, setScreen] = useState<Screen>(() => ({ name: SERVER_URL && codeFromHash() ? 'party' : 'home' }));

  const [sheet, setSheet] = useState<Start | null>(null);

  const [rounds, setRounds] = useState(0);
  const scene = SCENES[Math.max(0, rounds - 1) % SCENES.length];

  const load = () => {
    setFailed(false);
    loadWords().then(setWords, () => setFailed(true));
  };
  useEffect(load, []);

  // Tapping an invite while the game is already open only changes the hash.
  useEffect(() => {
    const invited = () => {
      if (SERVER_URL && codeFromHash()) setScreen((s) => (s.name === 'home' ? { name: 'party' } : s));
    };
    window.addEventListener('hashchange', invited);
    return () => window.removeEventListener('hashchange', invited);
  }, []);

  // Layout effect: writes at once, so a quick reload or app switch can't lose a choice.
  useLayoutEffect(() => {
    persist(saved);
    setMuted(saved.muted);
  }, [saved]);

  const play = () => {
    if (!words) return;
    unlockAudio();
    setRounds(rounds + 1);
    const config = configFor(saved);
    setScreen({ name: 'game', round: { config, ...makeBoard(config, words.dict, words.common) } });
  };

  const finish = (result: RoundResult) => {
    const { config, score } = result;
    const key = bestKey(config);
    const previous = saved.best[key];
    const newBest = config.mode !== 'daily' && score > (previous ?? 0);
    const day = config.mode === 'daily' ? config.seed.replace('daily:', '') : null;
    setSaved({
      ...saved,
      best: newBest ? { ...saved.best, [key]: score } : saved.best,
      daily: day && saved.daily[day] === undefined ? { ...saved.daily, [day]: score } : saved.daily,
    });
    setScreen({ name: 'results', result, newBest });
  };

  const home = () => setScreen({ name: 'home' });

  const leaderboard = SERVER_URL
    ? { name: saved.name, on: saved.leaderboard, onJoin: (name: string) => setSaved((s) => ({ ...s, name, leaderboard: true })), onOpen: setSheet, onClose: () => setSheet(null) }
    : undefined;

  const show = () => {
  if (screen.name === 'party') {
    return <Party saved={saved} words={words} leaderboard={leaderboard} onChange={(patch) => setSaved((s) => ({ ...s, ...patch }))} onExit={home} />;
  }
  if (screen.name === 'game' && words) {
    return <Game key={screen.round.config.seed} round={screen.round} scene={scene} dict={words.dict} hints={screen.round.config.mode === 'daily' ? undefined : words.common} onFinish={finish} onQuit={home} />;
  }
  if (screen.name === 'results' && words) {
    return (
      <Results
        scene={scene}
        result={screen.result}
        common={words.common}
        newBest={screen.newBest}
        leaderboard={leaderboard}
        onAgain={play}
        onHome={home}
      />
    );
  }
  return (
    <Home
      saved={saved}
      status={words ? 'ready' : failed ? 'error' : 'loading'}
      onChange={(patch) => setSaved({ ...saved, ...patch })}
      onPlay={play}
      onFriends={SERVER_URL ? () => { unlockAudio(); setScreen({ name: 'party' }); } : undefined}
      onLeaderboard={SERVER_URL ? () => setSheet({ mode: saved.mode, size: saved.size, seconds: saved.seconds, minLength: saved.minLength }) : undefined}
      onRetry={load}
    />
  );
  };

  return (
    <>
      {show()}
      {sheet && SERVER_URL && (
        <Leaderboard start={sheet} saved={saved} onChange={(patch) => setSaved((s) => ({ ...s, ...patch }))} onClose={() => setSheet(null)} />
      )}
    </>
  );
}
