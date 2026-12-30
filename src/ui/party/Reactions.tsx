import { useState } from 'preact/hooks';
import { REACTIONS } from '../../core/party';

interface Props {
  onReact: (emoji: string) => void;
}

/** Tap one and it floats up on every phone in the room. */
export function Reactions({ onReact }: Props) {
  return (
    <div class="reactions" role="group" aria-label="Reactions">
      {REACTIONS.map((emoji) => (
        <button key={emoji} onClick={() => onReact(emoji)} aria-label={`Send ${emoji}`}>{emoji}</button>
      ))}
    </div>
  );
}

/** The same, folded into one corner button: the standings have no room to spare on a small phone. */
export function ReactionCorner({ onReact }: Props) {
  const [open, setOpen] = useState(false);
  return (
    <div class="reaction-corner">
      {open && <Reactions onReact={onReact} />}
      <button class="round-button" onClick={() => setOpen(!open)} aria-expanded={open} aria-label={open ? 'Close reactions' : 'React'}>
        {open ? '✕' : REACTIONS[0]}
      </button>
    </div>
  );
}
