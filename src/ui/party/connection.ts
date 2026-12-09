import type { ClientMessage, ServerMessage } from '../../core/party';

export type LinkStatus = 'open' | 'lost' | 'replaced';

export interface Link {
  send: (message: ClientMessage) => void;
  close: () => void;
}

/** A socket that rejoins by itself after locked screens and network changes. */
export function connect(
  url: string,
  hello: () => ClientMessage,
  on: { message: (message: ServerMessage) => void; status: (status: LinkStatus) => void },
): Link {
  let socket: WebSocket | null = null;
  let closed = false;
  let retries = 0;
  let retryTimer = 0;
  let pongTimer = 0;

  const open = () => {
    clearTimeout(retryTimer);
    if (closed) return;
    const ws = new WebSocket(url);
    socket = ws;
    ws.onopen = () => {
      retries = 0;
      ws.send(JSON.stringify(hello()));
      on.status('open');
    };
    ws.onmessage = (event) => {
      if (socket !== ws) return;
      clearTimeout(pongTimer);
      if (event.data !== 'pong') on.message(JSON.parse(event.data));
    };
    ws.onclose = (event) => {
      if (socket !== ws || closed) return;
      socket = null;
      clearTimeout(pongTimer);
      // 4000: this player connected elsewhere. 4001: the server said no.
      if (event.code === 4000 || event.code === 4001) {
        closed = true;
        if (event.code === 4000) on.status('replaced');
        return;
      }
      on.status('lost');
      retryTimer = window.setTimeout(open, Math.min(5000, 500 * 2 ** retries++));
    };
  };

  // A phone can wake up holding a socket that is silently dead.
  const check = () => {
    if (closed) return;
    if (!socket) return open();
    if (socket.readyState !== WebSocket.OPEN) return;
    socket.send('ping');
    clearTimeout(pongTimer);
    pongTimer = window.setTimeout(() => {
      const dead = socket;
      socket = null;
      dead?.close();
      on.status('lost');
      open();
    }, 4000);
  };
  const wake = () => {
    if (!document.hidden) check();
  };
  document.addEventListener('visibilitychange', wake);
  window.addEventListener('online', wake);
  const heartbeat = window.setInterval(check, 15000);
  open();

  return {
    // Anything dropped while offline is sent again after rejoining.
    send(message) {
      if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message));
    },
    close() {
      closed = true;
      clearTimeout(retryTimer);
      clearTimeout(pongTimer);
      clearInterval(heartbeat);
      document.removeEventListener('visibilitychange', wake);
      window.removeEventListener('online', wake);
      socket?.close(1000);
    },
  };
}
