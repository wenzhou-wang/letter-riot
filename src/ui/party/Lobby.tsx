import { useState } from 'preact/hooks';
import type { RoomSettings, RoomView } from '../../core/party';
import type { GridSize } from '../../core/types';
import { Choice } from '../Home';
import { TIMERS } from '../storage';
import { Avatar } from './Avatar';
import { inviteLink } from './config';
import { LeaveConfirm } from './LeaveConfirm';
import { Wins } from './Wins';

interface Props {
  code: string;
  view: RoomView;
  settings: RoomSettings;
  ready: boolean;
  /** Only the host's change is accepted. */
  onSettings: (patch: Partial<RoomSettings>) => void;
  onStart: () => void;
  onLeave: () => void;
  /** Host only. */
  onRemove: (id: number) => void;
}

export function Lobby({ code, view, settings, ready, onSettings, onStart, onLeave, onRemove }: Props) {
  const [shared, setShared] = useState('');
  const [leaving, setLeaving] = useState(false);
  const [removing, setRemoving] = useState<number | null>(null);
  const host = view.players.find((p) => p.host);
  const isHost = host?.id === view.you;
  // Looked up each time, so the question goes away if they leave by themselves.
  const target = view.players.find((p) => p.id === removing);

  const invite = async () => {
    const url = inviteLink(code);
    try {
      if (navigator.share) {
        await navigator.share({ title: 'Letter Riot', text: `Join my Letter Riot room ${code}`, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      setShared('Link copied');
    } catch (error) {
      // Closing the share sheet is not a failure.
      if ((error as Error).name !== 'AbortError') setShared(url);
    }
  };

  return (
    <main class="screen home lobby">
      <button class="round-button back" onClick={() => setLeaving(true)} aria-label="Leave room">✕</button>
      <p class="note room-label">Room code</p>
      <div class="room-code" aria-label={`Room code ${code}`}>
        {[...code].map((letter, i) => <span class="logo-tile" key={i}>{letter}</span>)}
      </div>
      <button class="secondary" onClick={invite}>Invite friends</button>
      {shared && <p class="note link-text">{shared}</p>}

      <section class="panel players">
        {view.players.map((p) => (
          <div class={`player ${p.online ? '' : 'away'}`} key={p.id}>
            <Avatar id={p.id} name={p.name} />
            <span>{p.name}{p.id === view.you && ' (you)'}</span>
            <small>
              {p.wins > 0 && <Wins count={p.wins} />} {p.host ? 'Host' : p.online ? '' : 'Away'}
            </small>
            {isHost && p.id !== view.you && (
              <button class="remove" onClick={() => setRemoving(p.id)} aria-label={`Remove ${p.name}`}>✕</button>
            )}
          </div>
        ))}
      </section>

      {isHost ? (
        <>
          <section class="panel">
            <Choice<GridSize> label="Board" value={settings.size} options={[[4, '4×4'], [5, '5×5'], [6, '6×6']]} onPick={(size) => onSettings({ size })} />
            <Choice label="Time" value={settings.seconds} options={TIMERS.map((t) => [t, `${t}s`])} onPick={(seconds) => onSettings({ seconds })} />
            <Choice<3 | 4> label="Shortest word" value={settings.minLength} options={[[3, '3 letters'], [4, '4 letters']]} onPick={(minLength) => onSettings({ minLength })} />
          </section>
          <p class="note how">Words nobody else finds score double.</p>
          <button class="primary" disabled={!ready} onClick={onStart}>Start game</button>
        </>
      ) : (
        <>
          <section class="panel">
            <p class="note">{settings.size}×{settings.size} board · {settings.seconds}s · words of {settings.minLength}+ letters</p>
          </section>
          <p class="note how">Words nobody else finds score double.</p>
          {/* Where the host's Start button is, so it is clear who starts. */}
          <button class="primary wait" disabled>Waiting for {host?.name ?? 'the host'}…</button>
        </>
      )}
      {isHost && target && (
        <div class="overlay paused" role="dialog" aria-label={`Remove ${target.name}?`}>
          <h2>Remove {target.name}?</h2>
          <p class="note">They won't be able to rejoin this room.</p>
          <button class="primary" onClick={() => setRemoving(null)}>Cancel</button>
          <button
            class="secondary"
            onClick={() => {
              onRemove(target.id);
              setRemoving(null);
            }}
          >
            Remove
          </button>
        </div>
      )}
      {leaving && <LeaveConfirm onStay={() => setLeaving(false)} onLeave={onLeave} />}
    </main>
  );
}
