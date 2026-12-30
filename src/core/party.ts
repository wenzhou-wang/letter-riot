// Multiplayer room rules and the messages between phones and server.
// No DOM and no server APIs, so both sides share it and tests can drive it directly.
import { findPath } from './board';
import { wordPoints } from './rules';
import { MIN_LENGTHS, type Board, type GridSize, type MinLength } from './types';

export const MAX_PLAYERS = 12;
const MAX_WORDS = 600;
export const COUNTDOWN_MS = 3000;
/** How long to wait for last words after the clock ends. */
export const GRACE_MS = 4000;

/** What players can send each other between rounds. */
export const REACTIONS = ['😂', '🔥', '😱', '👏', '😭'];
/** The shortest time between two reactions from one player. */
export const REACTION_GAP_MS = 200;

export interface RoundSetup {
  board: Board;
  seconds: number;
  minLength: MinLength;
}

/** The host's choices for the next round. They live in the room, so whoever hosts next keeps them. */
export interface RoomSettings {
  size: GridSize;
  seconds: number;
  minLength: MinLength;
}

export const DEFAULT_SETTINGS: RoomSettings = { size: 4, seconds: 90, minLength: 3 };

export interface PlayerInfo {
  id: number;
  name: string;
  online: boolean;
  host: boolean;
  /** Rounds won since joining this room. A tie counts for each winner. */
  wins: number;
}

export interface ScoredWord {
  word: string;
  points: number;
  /** Nobody else found it: worth double. */
  unique: boolean;
}

export interface Standing {
  id: number;
  name: string;
  score: number;
  words: ScoredWord[];
}

export interface LiveRound extends RoundSetup {
  number: number;
  /** Milliseconds from the moment of sending, so phone clocks don't have to agree. */
  startsIn: number;
  endsIn: number;
  yourWords: string[];
}

export type ClientMessage =
  /** `reactions` says this copy of the game can show them. An older one, still open in a tab, would break. */
  | { type: 'join'; key: string; name: string; create: boolean; settings?: RoomSettings; reactions?: boolean }
  | { type: 'settings'; settings: Partial<RoomSettings> }
  | { type: 'start'; round: RoundSetup }
  | { type: 'words'; round: number; words: string[]; done?: boolean }
  | { type: 'react'; emoji: string }
  | { type: 'leave' }
  | { type: 'remove'; id: number };

export interface RoomView {
  type: 'state';
  you: number;
  players: PlayerInfo[];
  settings: RoomSettings;
  phase: 'lobby' | 'playing' | 'results';
  round: LiveRound | null;
  results: Standing[] | null;
}

export type ServerMessage = RoomView | { type: 'reaction'; id: number; emoji: string } | { type: 'error'; message: string };

export interface RoomState {
  nextId: number;
  /** `key` is each phone's secret for rejoining; it is never sent to anyone. */
  players: { id: number; key: string; name: string; online: boolean; wins?: number }[];
  rounds: number;
  settings: RoomSettings;
  round: null | {
    number: number;
    setup: RoundSetup;
    startsAt: number;
    endsAt: number;
    words: Record<number, string[]>;
    done: number[];
  };
  results: Standing[] | null;
  /** Keys of phones the host removed. They can't come back to this room. */
  removed?: string[];
}

export const REMOVED = 'The host removed you from this room.';

export const emptyRoom = (): RoomState => ({ nextId: 1, players: [], rounds: 0, settings: { ...DEFAULT_SETTINGS }, round: null, results: null, removed: [] });

export const cleanName = (name: unknown): string =>
  (typeof name === 'string' ? name : '').replace(/\s+/g, ' ').trim().slice(0, 14) || 'Player';

export function join(
  room: RoomState,
  message: { key: unknown; name: unknown; create: unknown; settings?: unknown },
): { id: number } | { error: string } {
  const { key } = message;
  if (typeof key !== 'string' || key.length < 8 || key.length > 64) return { error: 'Something went wrong. Reload the page.' };

  const known = room.players.find((p) => p.key === key);
  if (room.removed?.includes(key) && !message.create) return { error: REMOVED };
  if (known) {
    known.online = true;
    known.name = cleanName(message.name);
    return { id: known.id };
  }
  if (message.create) {
    if (room.players.some((p) => p.online)) return { error: 'That room code is taken. Try again.' };
    Object.assign(room, emptyRoom());
    // A new room starts with what its creator had picked.
    Object.assign(room.settings, validSettings(message.settings));
  } else if (room.players.length === 0) {
    return { error: 'No room with that code.' };
  }
  if (room.players.length >= MAX_PLAYERS) {
    // Make space by dropping someone who left long enough to be marked away.
    const away = room.players.findIndex((p) => !p.online);
    if (away < 0) return { error: 'That room is full.' };
    room.players.splice(away, 1);
  }
  const id = room.nextId++;
  room.players.push({ id, key, name: cleanName(message.name), online: true });
  return { id };
}

export function disconnect(room: RoomState, id: number): void {
  const player = room.players.find((p) => p.id === id);
  if (player) player.online = false;
}

export function leave(room: RoomState, id: number): void {
  room.players = room.players.filter((p) => p.id !== id);
  if (room.round) delete room.round.words[id];
}

/** The host takes someone out of the room, for a stranger or a leftover copy of a player. */
export function remove(room: RoomState, hostPlayer: number, target: unknown): boolean {
  const player = room.players.find((p) => p.id === target);
  if (!player || hostPlayer !== hostId(room) || player.id === hostPlayer) return false;
  room.removed = [...(room.removed ?? []), player.key].slice(-50);
  leave(room, player.id);
  return true;
}

/** The longest-standing player who is connected, so the creator gets the role back on return. */
export const hostId = (room: RoomState): number | undefined => room.players.find((p) => p.online)?.id;

const playing = (room: RoomState): boolean => room.round !== null && room.results === null;

const isMinLength = (n: unknown): n is MinLength => MIN_LENGTHS.includes(n as MinLength);

/** Keeps the valid parts, so a bad message can't break a room. */
function validSettings(input: unknown): Partial<RoomSettings> {
  const s = (typeof input === 'object' && input) || {};
  const { size, seconds, minLength } = s as Record<string, unknown>;
  const out: Partial<RoomSettings> = {};
  if (size === 4 || size === 5 || size === 6) out.size = size;
  if (Number.isInteger(seconds) && (seconds as number) >= 10 && (seconds as number) <= 600) out.seconds = seconds as number;
  if (isMinLength(minLength)) out.minLength = minLength;
  return out;
}

function validSetup(setup: RoundSetup | undefined): setup is RoundSetup {
  const size = setup?.board?.size;
  return (
    (size === 4 || size === 5 || size === 6) &&
    Array.isArray(setup!.board.cells) &&
    setup!.board.cells.length === size * size &&
    setup!.board.cells.every((face) => typeof face === 'string' && /^([A-Z]|QU)$/.test(face)) &&
    Number.isInteger(setup!.seconds) &&
    setup!.seconds >= 10 &&
    setup!.seconds <= 600 &&
    isMinLength(setup!.minLength)
  );
}

export function start(room: RoomState, id: number, setup: RoundSetup | undefined, now: number): boolean {
  if (id !== hostId(room) || playing(room) || !validSetup(setup)) return false;
  const startsAt = now + COUNTDOWN_MS;
  room.results = null;
  room.settings = { size: setup.board.size, seconds: setup.seconds, minLength: setup.minLength };
  room.round = {
    number: ++room.rounds,
    setup: { board: { size: setup.board.size, cells: [...setup.board.cells] }, seconds: setup.seconds, minLength: setup.minLength },
    startsAt,
    endsAt: startsAt + setup.seconds * 1000,
    words: {},
    done: [],
  };
  return true;
}

export function setSettings(room: RoomState, id: number, patch: unknown): boolean {
  if (id !== hostId(room) || playing(room)) return false;
  Object.assign(room.settings, validSettings(patch));
  return true;
}

export function addWords(
  room: RoomState,
  id: number,
  message: { round: unknown; words: unknown; done?: unknown },
  now: number,
): boolean {
  const { round } = room;
  if (!round || room.results || message.round !== round.number || now > round.endsAt + GRACE_MS) return false;
  if (!Array.isArray(message.words) || !room.players.some((p) => p.id === id)) return false;

  const mine = new Set(round.words[id] ?? []);
  for (const word of message.words.slice(0, MAX_WORDS)) {
    if (mine.size >= MAX_WORDS) break;
    // Phones check the dictionary; here we only make sure the word fits this board.
    if (typeof word !== 'string' || word.length < round.setup.minLength || word.length > 72 || !/^[a-z]+$/.test(word)) continue;
    if (!mine.has(word) && findPath(round.setup.board, word)) mine.add(word);
  }
  round.words[id] = [...mine];
  if (message.done && !round.done.includes(id)) round.done.push(id);
  return true;
}

/** Not during a round, when it would be in the way. */
export const canReact = (room: RoomState, emoji: unknown): emoji is string => !playing(room) && REACTIONS.includes(emoji as string);

export function standings(entries: { id: number; name: string; words: string[] }[]): Standing[] {
  const finders = new Map<string, number>();
  for (const { words } of entries) for (const word of words) finders.set(word, (finders.get(word) ?? 0) + 1);

  return entries
    .map(({ id, name, words }) => {
      const scored = words.map((word) => {
        const unique = entries.length > 1 && finders.get(word) === 1;
        return { word, unique, points: wordPoints(word) * (unique ? 2 : 1) };
      });
      scored.sort((a, b) => b.word.length - a.word.length || a.word.localeCompare(b.word));
      return { id, name, words: scored, score: scored.reduce((sum, w) => sum + w.points, 0) };
    })
    .sort((a, b) => b.score - a.score || b.words.length - a.words.length || a.id - b.id);
}

/** Scores the round once the clock has run out and everyone connected has reported, or after the grace period. */
export function finishIfReady(room: RoomState, now: number): boolean {
  const { round } = room;
  if (!round || room.results) return false;
  const everyoneIn = room.players.filter((p) => p.online).every((p) => round.done.includes(p.id));
  // A phone's clock may run a touch ahead of ours.
  if (!(now >= round.endsAt + GRACE_MS || (everyoneIn && now >= round.endsAt - 1500))) return false;

  const took = room.players.filter((p) => p.online || round.words[p.id]?.length);
  room.results = standings(took.map((p) => ({ id: p.id, name: p.name, words: round.words[p.id] ?? [] })));
  // Playing alone is not a win.
  const best = room.results[0]?.score ?? 0;
  if (took.length > 1 && best > 0) {
    for (const winner of room.results.filter((r) => r.score === best)) {
      const player = room.players.find((p) => p.id === winner.id)!;
      player.wins = (player.wins ?? 0) + 1;
    }
  }
  return true;
}

export const deadline = (room: RoomState): number | null => (playing(room) ? room.round!.endsAt + GRACE_MS : null);

export function view(room: RoomState, id: number, now: number): RoomView {
  const host = hostId(room);
  const { round, results } = room;
  return {
    type: 'state',
    you: id,
    players: room.players.map((p) => ({ id: p.id, name: p.name, online: p.online, host: p.id === host, wins: p.wins ?? 0 })),
    settings: room.settings,
    phase: !round ? 'lobby' : results ? 'results' : 'playing',
    round: round && {
      ...round.setup,
      number: round.number,
      startsIn: round.startsAt - now,
      endsIn: round.endsAt - now,
      yourWords: round.words[id] ?? [],
    },
    results,
  };
}
