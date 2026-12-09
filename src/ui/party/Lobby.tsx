import { useState } from 'preact/hooks';
import type { RoomView } from '../../core/party';
import type { GridSize } from '../../core/types';
import { Choice } from '../Home';
import { TIMERS, type Saved } from '../storage';
import { Avatar } from './Avatar';
import { inviteLink } from './config';

interface Props {
  code: string;
  view: RoomView;
  saved: Saved;
  ready: boolean;
  onChange: (patch: Partial<Saved>) => void;
  onStart: () => void;
  onLeave: () => void;
}

export function Lobby({ code, view, saved, ready, onChange, onStart, onLeave }: Props) {
  const [shared, setShared] = useState('');
  const host = view.players.find((p) => p.host);
  const isHost = host?.id === view.you;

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
      <button class="round-button back" onClick={onLeave} aria-label="Leave room">✕</button>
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
            <small>{p.host ? 'Host' : p.online ? '' : 'Away'}</small>
          </div>
        ))}
      </section>

      {isHost ? (
        <>
          <section class="panel">
            <Choice<GridSize> label="Board" value={saved.size} options={[[4, '4×4'], [5, '5×5'], [6, '6×6']]} onPick={(size) => onChange({ size })} />
            <Choice label="Time" value={saved.seconds} options={TIMERS.map((t) => [t, `${t}s`])} onPick={(seconds) => onChange({ seconds })} />
            <Choice<3 | 4> label="Shortest word" value={saved.minLength} options={[[3, '3 letters'], [4, '4 letters']]} onPick={(minLength) => onChange({ minLength })} />
          </section>
          <p class="note how">Words nobody else finds score double.</p>
          <button class="primary" disabled={!ready} onClick={onStart}>Start game</button>
        </>
      ) : (
        <p class="note how">Waiting for {host?.name ?? 'the host'} to start. Words nobody else finds score double.</p>
      )}
    </main>
  );
}
