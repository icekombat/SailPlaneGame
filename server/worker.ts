import { readCode } from '../src/net/protocol.ts';
import { Room, type Line } from './room.ts';

/**
 * Hülle für Cloudflare. Je Lobbycode gibt es genau ein „Durable Object“, das alle Verbindungen
 * dieser Lobby hält. Gespeichert wird nichts: Sind alle weg, ist auch die Lobby weg.
 */

interface Socket {
  accept(): void;
  send(text: string): void;
  close(code?: number, reason?: string): void;
  addEventListener(type: 'message' | 'close' | 'error', handler: (event: { data?: unknown }) => void): void;
}
declare const WebSocketPair: new () => { 0: Socket; 1: Socket };

interface Env {
  LOBBY: { idFromName(name: string): unknown; get(id: unknown): { fetch(request: Request): Promise<Response> } };
  /** Mit Komma getrennt: von welchen Seiten aus gespielt werden darf */
  ALLOWED_ORIGINS?: string;
}

export class Lobby {
  private readonly room = new Room(() => Date.now(), () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32, () => crypto.randomUUID());
  private timer: ReturnType<typeof setInterval> | null = null;

  async fetch(): Promise<Response> {
    const { 0: browser, 1: here } = new WebSocketPair();
    here.accept();
    const line: Line = {
      // Eine gerade abgerissene Verbindung darf die anderen nicht stören.
      send: (text) => { try { here.send(text); } catch { /* close folgt */ } },
      close: () => { try { here.close(1000); } catch { /* war schon zu */ } },
    };
    this.room.open(line);
    here.addEventListener('message', ({ data }) => this.room.receive(line, data));
    const gone = () => this.room.lost(line);
    here.addEventListener('close', gone);
    here.addEventListener('error', gone);
    this.timer ??= setInterval(() => {
      this.room.tick();
      // Ohne Uhr und Verbindungen räumt Cloudflare das Objekt von selbst weg.
      if (this.room.deserted && this.timer) {
        clearInterval(this.timer);
        this.timer = null;
      }
    }, 1000);
    return new Response(null, { status: 101, webSocket: browser } as ResponseInit);
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const code = readCode(/^\/lobby\/(\w+)$/.exec(new URL(request.url).pathname)?.[1] ?? '');
    if (!code) return new Response('Hier läuft der Lobbyserver von Endanflug.', { status: 404 });
    if (request.headers.get('Upgrade') !== 'websocket') return new Response('Nur für WebSockets', { status: 426 });
    const allowed = (env.ALLOWED_ORIGINS ?? '').split(',').map((o) => o.trim()).filter(Boolean);
    if (!allowed.includes(request.headers.get('Origin') ?? '')) return new Response('Von dieser Seite aus nicht erlaubt', { status: 403 });
    return env.LOBBY.get(env.LOBBY.idFromName(code)).fetch(request);
  },
};
