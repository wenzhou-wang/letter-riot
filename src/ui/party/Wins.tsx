/** A player's running score in this room. */
export function Wins({ count }: { count: number }) {
  const label = `${count} ${count === 1 ? 'round' : 'rounds'} won`;
  return <span class="wins" role="img" aria-label={label} title={label}>🏆 {count}</span>;
}
