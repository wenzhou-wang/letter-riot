import { useEffect, useLayoutEffect, useState } from 'preact/hooks';
import { boardLetters, dailyDate, decodeChallenge, type Challenge, type Rival } from '../core/challenge';
import { makeBoard } from '../core/rules';
import { solve } from '../core/solver';
import type { RoundResult } from '../core/types';
import { ChallengeButton, ChallengeIntro, clearLink, codeFromLink, firstScore, isCurrentDaily } from './Challenge';
import { Game, type Round } from './Game';
import { Home } from './Home';
import { Leaderboard, type Start } from './leaderboard/Leaderboard';
import { codeFromHash, SERVER_URL } from './party/config';
import { Party } from './party/Party';
import { Results } from './Results';
import { setMuted, unlockAudio } from './sound';
import { bestKey, configFor, loadSaved, persist, remember, type Saved } from './storage';
import { loadWords, type WordData } from './words';

type Screen =
  | { name: 'home' }
  | { name: 'party' }
  | { name: 'challenge'; challenge: Challenge | null }
  /** `ranked` is false for a board this phone has seen before: no leaderboard, no personal best. */
  | { name: 'game'; round: Round; rival?: Rival; ranked: boolean }
  | { name: 'results'; result: RoundResult; newBest: boolean; rival?: Rival; ranked: boolean; first: boolean };

/** Where a shared link leads: an invite to a room, or a friend's challenge. */
function linkedScreen(): Screen | undefined {
  if (SERVER_URL && codeFromHash()) return { name: 'party' };
  const code = codeFromLink();
  return code === undefined ? undefined : { name: 'challenge', challenge: decodeChallenge(code) };
}

export function App() {
  const [saved, setSaved] = useState<Saved>(loadSaved);
  const [words, setWords] = useState<WordData | null>(null);
  const [failed, setFailed] = useState(false);
  const [screen, setScreen] = useState<Screen>(() => linkedScreen() ?? { name: 'home' });

  const [sheet, setSheet] = useState<Start | null>(null);


  const load = () => {
    setFailed(false);
    loadWords().then(setWords, () => setFailed(true));
  };
  useEffect(load, []);

  // Tapping a link while the game is already open only changes the hash. A round or a room isn't interrupted.
  useEffect(() => {
    const invited = () => setScreen((s) => (s.name === 'game' || s.name === 'party' ? s : linkedScreen() ?? s));
    window.addEventListener('hashchange', invited);
    return () => window.removeEventListener('hashchange', invited);
  }, []);

  // Layout effect: writes at once, so a quick reload or app switch can't lose a choice.
  useLayoutEffect(() => {
    persist(saved);
    setMuted(saved.muted);
  }, [saved]);

  const play = (options: Parameters<typeof configFor>[0]) => {
    if (!words) return;
    unlockAudio();
    clearLink();
    const config = configFor(options);
    setScreen({ name: 'game', round: { config, ...makeBoard(config, words.dict, words.common) }, ranked: true });
  };

  const accept = (challenge: Challenge) => {
    if (!words) return;
    unlockAudio();
    const { config, board, rival } = challenge;
    const ranked = config.mode === 'daily' ? isCurrentDaily(challenge) : firstScore(saved, challenge) === undefined;
    // Noted now, so quitting halfway doesn't make the board new again.
    setSaved((s) => ({ ...s, seen: remember(s.seen, boardLetters(board), null) }));
    setScreen({ name: 'game', round: { config, board, solutions: solve(board, words.dict, config.minLength) }, rival, ranked });
  };

  const finish = (result: RoundResult, { rival, ranked }: { rival?: Rival; ranked: boolean }) => {
    const { config, score } = result;
    const key = bestKey(config);
    const previous = saved.best[key];
    const newBest = ranked && config.mode !== 'daily' && score > (previous ?? 0);
    const day = dailyDate(config);
    const first = typeof firstScore(saved, result) !== 'number';
    setSaved({
      ...saved,
      best: newBest ? { ...saved.best, [key]: score } : saved.best,
      daily: day && ranked && saved.daily[day] === undefined ? { ...saved.daily, [day]: score } : saved.daily,
      seen: rival ? remember(saved.seen, boardLetters(result.board), score) : saved.seen,
    });
    setScreen({ name: 'results', result, newBest, rival, ranked, first });
  };

  const home = () => {
    clearLink();
    setScreen({ name: 'home' });
  };

  const leaderboard = SERVER_URL
    ? { name: saved.name, on: saved.leaderboard, onJoin: (name: string) => setSaved((s) => ({ ...s, name, leaderboard: true })), onOpen: setSheet, onClose: () => setSheet(null) }
    : undefined;

  const status = words ? 'ready' : failed ? 'error' : 'loading';

  const show = () => {
  if (screen.name === 'party') {
    return <Party saved={saved} words={words} leaderboard={leaderboard} onChange={(patch) => setSaved((s) => ({ ...s, ...patch }))} onExit={home} />;
  }
  if (screen.name === 'game' && words) {
    return <Game key={screen.round.config.seed} round={screen.round} dict={words.dict} hints={screen.round.config.mode === 'daily' ? undefined : words.common} rival={screen.rival} onFinish={(result) => finish(result, screen)} onQuit={home} />;
  }
  if (screen.name === 'results' && words) {
    const { result, rival } = screen;
    const { config, board, score, found } = result;
    // Only a first try is worth sending: a second one had a head start.
    const challenge = screen.first && score > 0 && (
      <ChallengeButton
        challenge={{ config, board, rival: { name: saved.name, score, words: found.length } }}
        onSend={() => setSaved((s) => ({ ...s, seen: remember(s.seen, boardLetters(board), score) }))}
      />
    );
    return (
      <Results
        result={result}
        rival={rival}
        challenge={challenge}
        common={words.common}
        newBest={screen.newBest}
        leaderboard={screen.ranked ? leaderboard : undefined}
        onAgain={() => play(config)}
        onHome={home}
      />
    );
  }
  if (screen.name === 'challenge') {
    return <ChallengeIntro challenge={screen.challenge} saved={saved} status={status} onAccept={accept} onHome={home} onRetry={load} />;
  }
  return (
    <Home
      saved={saved}
      status={status}
      onChange={(patch) => setSaved({ ...saved, ...patch })}
      onPlay={() => play(saved)}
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
