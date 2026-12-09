/** Where the room server lives. Empty hides multiplayer. Set VITE_SERVER_URL for builds. */
export const SERVER_URL: string =
  import.meta.env.VITE_SERVER_URL ?? (import.meta.env.DEV ? `ws://${location.hostname}:8787` : '');

// No vowels, so a code never spells anything.
const LETTERS = 'BCDFGHJKLMNPQRSTVWXZ';

// getRandomValues also works over plain http on the home Wi-Fi, unlike randomUUID.
const randoms = (n: number) => Array.from(crypto.getRandomValues(new Uint32Array(n)));

export const newCode = (): string => randoms(4).map((r) => LETTERS[r % LETTERS.length]).join('');

export const codeFromHash = (): string => location.hash.match(/^#room=([a-z]{4})$/i)?.[1].toUpperCase() ?? '';

export const inviteLink = (code: string): string => `${location.origin}${location.pathname}#room=${code}`;

const KEY = 'letter-riot:player';
let key = '';

/** This phone's secret, which lets it rejoin a room as the same player. */
export function playerKey(): string {
  if (key) return key;
  const fresh = randoms(4).map((r) => r.toString(36)).join('-');
  try {
    key = localStorage.getItem(KEY) ?? fresh;
    localStorage.setItem(KEY, key);
  } catch {
    key = fresh;
  }
  return key;
}
