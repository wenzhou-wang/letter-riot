// One Durable Object per room. Rules live in src/core/party.ts; this only moves messages.
import { DurableObject } from 'cloudflare:workers';
import * as party from '../../src/core/party';
import { parsePost, validBoard } from '../../src/core/scores';
import type { Leaderboard } from './leaderboard';

export { Leaderboard } from './leaderboard';

interface Env {
  ROOMS: DurableObjectNamespace<Room>;
  LEADERBOARD: DurableObjectNamespace<Leaderboard>;
  /** Comma-separated sites allowed to connect. */
  ALLOWED_ORIGINS: string;
}

/** Rooms are wiped after this long without activity. */
const IDLE_MS = 12 * 60 * 60 * 1000;
const MAX_MESSAGE = 20_000;

/** True under `wrangler dev`, where any page on this machine or Wi-Fi may connect. */
const isLocal = (host: string) => /^(localhost|127\.0\.0\.1|10\.[\d.]+|192\.168\.[\d.]+|172\.(1[6-9]|2\d|3[01])\.[\d.]+)$/.test(host);

const MAX_BODY = 2000;

const allowed = (request: Request, env: Env): boolean =>
  isLocal(new URL(request.url).hostname) || env.ALLOWED_ORIGINS.split(',').includes(request.headers.get('Origin') ?? '');

async function playerId(key: string): Promise<string> {
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key)));
  return [...hash.slice(0, 8)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** POST /scores/<board>: post a score, or just read the board. Other sites are turned away. */
async function scores(request: Request, env: Env, board: string): Promise<Response> {
  if (!allowed(request, env)) return new Response('Forbidden', { status: 403 });
  const cors = {
    'Access-Control-Allow-Origin': request.headers.get('Origin') ?? '',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
  const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: cors });

  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (request.method !== 'POST') return reply({ error: 'POST only' }, 405);

  const text = await request.text();
  let body: unknown;
  try {
    body = text.length <= MAX_BODY ? JSON.parse(text) : null;
  } catch {
    body = null;
  }
  const parsed = parsePost(body);
  if ('error' in parsed) return reply(parsed, 400);
  const { key, ...post } = parsed.post;
  if (!validBoard(board, Date.now(), post.score !== undefined)) return reply({ error: 'No such board' }, 400);

  return reply(await env.LEADERBOARD.get(env.LEADERBOARD.idFromName('all')).record(board, await playerId(key), post));
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const board = url.pathname.match(/^\/scores\/([^/]+)$/)?.[1];
    if (board) return scores(request, env, decodeURIComponent(board));

    const code = url.pathname.match(/^\/room\/([A-Z]{4})$/)?.[1];
    if (!code) return new Response('Letter Riot server', { status: url.pathname === '/' ? 200 : 404 });
    if (request.headers.get('Upgrade') !== 'websocket') return new Response('Expected a WebSocket', { status: 426 });
    if (!allowed(request, env)) return new Response('Forbidden', { status: 403 });
    return env.ROOMS.get(env.ROOMS.idFromName(code)).fetch(request);
  },
};

export class Room extends DurableObject<Env> {
  private room = party.emptyRoom();
  /** When each player last reacted. */
  private reacted = new Map<number, number>();

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    // Heartbeats are answered without waking the room.
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    void ctx.blockConcurrencyWhile(async () => {
      const stored = await ctx.storage.get<party.RoomState>('room');
      // Rooms saved before options lived in the room get the defaults.
      if (stored) this.room = { ...party.emptyRoom(), ...stored };
    });
  }

  async fetch(): Promise<Response> {
    const [client, server] = Object.values(new WebSocketPair());
    // Hibernatable: connected phones cost nothing while the room is quiet.
    this.ctx.acceptWebSocket(server);
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(socket: WebSocket, raw: string | ArrayBuffer): Promise<void> {
    if (typeof raw !== 'string' || raw.length > MAX_MESSAGE) return;
    let message: party.ClientMessage;
    try {
      message = JSON.parse(raw);
    } catch {
      return;
    }
    const now = Date.now();
    const id = this.idOf(socket);

    if (message?.type === 'join') {
      const result = party.join(this.room, message);
      if ('error' in result) {
        this.send(socket, { type: 'error', message: result.error });
        socket.close(4001, 'refused');
        return;
      }
      // The same phone reconnecting replaces its old connection.
      for (const other of this.ctx.getWebSockets()) {
        if (other !== socket && this.idOf(other) === result.id) {
          other.serializeAttachment(null);
          other.close(4000, 'replaced');
        }
      }
      socket.serializeAttachment({ id: result.id, reactions: message.reactions === true });
      await this.commit(now, true);
    } else if (id === undefined) {
      return;
    } else if (message?.type === 'start') {
      if (party.start(this.room, id, message.round, now)) await this.commit(now, true);
    } else if (message?.type === 'settings') {
      if (party.setSettings(this.room, id, message.settings)) await this.commit(now, true);
    } else if (message?.type === 'words') {
      if (party.addWords(this.room, id, message, now)) await this.commit(now, false);
    } else if (message?.type === 'react') {
      // A little slack, since messages can arrive closer together than they were sent.
      if (!party.canReact(this.room, message.emoji) || now - (this.reacted.get(id) ?? 0) < party.REACTION_GAP_MS / 2) return;
      this.reacted.set(id, now);
      for (const other of this.ctx.getWebSockets()) {
        const to = this.attached(other);
        if (to?.reactions && to.id !== id) this.send(other, { type: 'reaction', id, emoji: message.emoji });
      }
    } else if (message?.type === 'remove') {
      if (!party.remove(this.room, id, message.id)) return;
      for (const other of this.ctx.getWebSockets()) {
        if (this.idOf(other) !== message.id) continue;
        this.send(other, { type: 'error', message: party.REMOVED });
        other.serializeAttachment(null);
        other.close(4001, 'removed');
      }
      await this.commit(now, true);
    } else if (message?.type === 'leave') {
      party.leave(this.room, id);
      socket.serializeAttachment(null);
      socket.close(1000, 'left');
      await this.commit(now, true);
    }
  }

  async webSocketClose(socket: WebSocket): Promise<void> {
    // Answer the goodbye, or the phone waits ten seconds before reconnecting.
    try {
      socket.close(1000);
    } catch {
      // Already closed.
    }
    await this.gone(socket);
  }

  async webSocketError(socket: WebSocket): Promise<void> {
    await this.gone(socket);
  }

  async alarm(): Promise<void> {
    const now = Date.now();
    if (party.finishIfReady(this.room, now)) await this.commit(now, true);
    else if (party.deadline(this.room) === null && this.ctx.getWebSockets().length === 0) {
      this.room = party.emptyRoom();
      await this.ctx.storage.deleteAll();
    } else await this.ctx.storage.setAlarm(party.deadline(this.room) ?? now + IDLE_MS);
  }

  private async gone(socket: WebSocket): Promise<void> {
    const id = this.idOf(socket);
    if (id === undefined) return;
    socket.serializeAttachment(null);
    party.disconnect(this.room, id);
    await this.commit(Date.now(), true);
  }

  /** Saves, scores the round if it is over, and tells everyone when something visible changed. */
  private async commit(now: number, announce: boolean): Promise<void> {
    const finished = party.finishIfReady(this.room, now);
    await this.ctx.storage.put('room', this.room);
    await this.ctx.storage.setAlarm(party.deadline(this.room) ?? now + IDLE_MS);
    if (!announce && !finished) return;
    for (const socket of this.ctx.getWebSockets()) {
      const id = this.idOf(socket);
      if (id !== undefined) this.send(socket, party.view(this.room, id, now));
    }
  }

  private attached(socket: WebSocket): { id: number; reactions?: boolean } | null {
    return socket.deserializeAttachment();
  }

  private idOf(socket: WebSocket): number | undefined {
    return this.attached(socket)?.id;
  }

  private send(socket: WebSocket, message: party.ServerMessage): void {
    try {
      socket.send(JSON.stringify(message));
    } catch {
      // Already closing; the close handler tidies up.
    }
  }
}
