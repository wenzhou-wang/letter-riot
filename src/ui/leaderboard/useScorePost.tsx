import { useEffect, useState } from 'preact/hooks';
import type { RoundConfig, RoundResult } from '../../core/types';
import { postScore } from './api';

/** Present only when a leaderboard server is set up. */
export interface LeaderboardLink {
  name: string;
  on: boolean;
  /** Called with the name chosen when joining. */
  onJoin: (name: string) => void;
  onOpen: (config: RoundConfig) => void;
  onClose: () => void;
}

type Post = { state: 'idle' } | { state: 'posting' } | { state: 'failed' } | { state: 'done'; rank: number; total: number };

/** Posts a finished round for players who joined, and offers joining to those who haven't. */
export function useScorePost(result: RoundResult, lb: LeaderboardLink | undefined) {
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
    if (lb?.on && lb.name && result.score > 0) send(lb.name);
  }, []);

  const badge = lb && result.score > 0 && (
    <button class="board-note" onClick={() => (lb.on && lb.name ? lb.onOpen(result.config) : setJoining(true))}>
      {post.state === 'posting' ? 'Posting…' : post.state === 'done' ? `#${post.rank} of ${post.total} 🏆` : post.state === 'failed' ? 'Leaderboard offline' : 'Join leaderboard 🏆'}
    </button>
  );

  const prompt = joining && lb && (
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
  );

  return { badge, prompt };
}
