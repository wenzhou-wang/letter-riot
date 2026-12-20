/** Leaving by a stray tap is easy on a screen where everyone else is waiting, so ask first. */
export function LeaveConfirm({ onStay, onLeave }: { onStay: () => void; onLeave: () => void }) {
  return (
    <div class="overlay paused" role="dialog" aria-label="Leave this room?">
      <h2>Leave this room?</h2>
      <p class="note">You can come back with the room code.</p>
      <button class="primary" onClick={onStay}>Stay</button>
      <button class="secondary" onClick={onLeave}>Leave</button>
    </div>
  );
}
