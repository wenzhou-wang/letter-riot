export const playerColor = (id: number): string => `var(--player-${((id - 1) % 8) + 1})`;

export function Avatar({ id, name }: { id: number; name: string }) {
  return (
    <span class="avatar" style={{ background: playerColor(id) }} aria-hidden="true">
      {[...name][0]?.toUpperCase()}
    </span>
  );
}
