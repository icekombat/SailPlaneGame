import type { LobbyState, Pose, Refusal, Score, Settings, ToClient, ToServer } from '../net/protocol';

declare const __VERSION__: string;

/** Adresse des Lobbyservers. Beim Entwickeln läuft er unter derselben Adresse wie das Spiel. */
const SERVER: string = import.meta.env.VITE_LOBBY_SERVER || (import.meta.env.DEV || ['localhost', '127.0.0.1'].includes(location.hostname) ? location.origin.replace(/^http/, 'ws') : '');
/** Ohne Server bleibt „Mit Freunden“ verborgen. */
export const onlinePossible = SERVER !== '' && location.protocol !== 'file:';

const TOKENS_KEY = 'sailplane.lobby';
const RETRY_MS = [300, 1000, 2000, 3000, 4000, 5000, 5000];

export interface Listener {
  lobby(state: LobbyState): void;
  pose(id: number, round: number, pose: Pose): void;
  /** `lost`: Auch mehrere Versuche halfen nicht. */
  end(why: Refusal | 'lost'): void;
  link(up: boolean): void;
}

/** Leitung zur Lobby: verbindet neu, wenn sie abreißt, und kennt die Uhr des Servers. */
export class Connection {
  id = 0;
  lobby: LobbyState | null = null;
  private socket: WebSocket | null = null;
  private token = '';
  private tries = 0;
  private closed = false;
  private retry = 0;
  /** Serverzeit minus eigene Uhr, gemessen an der schnellsten Antwort */
  private offset = 0;
  private best = Infinity;
  private readonly clock: ReturnType<typeof setInterval>;

  constructor(readonly code: string, private readonly name: string, private create: boolean, private readonly flying: () => number | undefined, private readonly on: Listener) {
    this.token = this.create ? '' : readToken(code);
    this.connect();
    this.clock = setInterval(() => this.askClock(), 5000);
  }

  /** Zeit des Servers in Millisekunden */
  get now(): number {
    return performance.now() + this.offset;
  }

  get isHost(): boolean {
    return this.lobby?.host === this.id;
  }

  private connect(): void {
    const socket = new WebSocket(`${SERVER}/lobby/${this.code}`);
    this.socket = socket;
    const silence = setTimeout(() => socket.close(), 8000);
    socket.onopen = () => {
      clearTimeout(silence);
      this.say({ t: 'join', name: this.name, version: __VERSION__, create: this.create && !this.id, token: this.token || undefined, flying: this.flying() });
      // Mehrere Proben dicht hintereinander, die schnellste ist die genaueste.
      this.best = Infinity;
      for (let i = 0; i < 6; i++) setTimeout(() => this.askClock(), i * 150);
    };
    socket.onmessage = (e) => this.socket === socket && this.hear(JSON.parse(String(e.data)) as ToClient);
    socket.onclose = () => {
      clearTimeout(silence);
      if (this.closed || this.socket !== socket) return;
      this.socket = null;
      this.on.link(false);
      if (this.tries >= RETRY_MS.length) return this.end('lost');
      this.retry = window.setTimeout(() => this.connect(), RETRY_MS[this.tries++]);
    };
  }

  private hear(m: ToClient): void {
    switch (m.t) {
      case 'welcome':
        this.id = m.id;
        this.token = m.token;
        this.tries = 0;
        saveToken(this.code, m.token);
        return this.on.link(true);
      case 'lobby':
        this.lobby = m.lobby;
        return this.on.lobby(m.lobby);
      case 'clock': {
        const now = performance.now();
        const trip = now - m.sent;
        // Uhren laufen leicht auseinander, deshalb verliert eine alte gute Messung langsam an Gewicht.
        this.best += 2;
        if (trip > this.best) return;
        this.best = trip;
        this.offset = m.server + trip / 2 - now;
        return;
      }
      case 'pose': return this.on.pose(m.id, m.round, m.pose);
      case 'refused':
        forgetToken(this.code);
        return this.end(m.why);
    }
  }

  private askClock(): void {
    this.say({ t: 'clock', sent: performance.now() });
  }

  private say(message: ToServer): void {
    if (this.socket?.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify(message));
  }

  set(settings: Settings): void {
    this.say({ t: 'settings', settings });
  }
  start(): void {
    this.say({ t: 'start' });
  }
  kick(id: number): void {
    this.say({ t: 'kick', id });
  }
  pose(round: number, pose: Pose): void {
    this.say({ t: 'pose', round, pose });
  }
  finish(round: number, score: Score): void {
    this.say({ t: 'finish', round, score });
  }
  quit(round: number): void {
    this.say({ t: 'quit', round });
  }

  private end(why: Refusal | 'lost'): void {
    this.close();
    this.on.end(why);
  }

  leave(): void {
    this.say({ t: 'leave' });
    forgetToken(this.code);
    this.close();
  }

  private close(): void {
    this.closed = true;
    clearInterval(this.clock);
    clearTimeout(this.retry);
    this.socket?.close();
    this.socket = null;
  }
}

/** Der Schlüssel zum eigenen Platz gilt nur für diesen Tab und nur für eine Lobby. */
function readToken(code: string): string {
  try {
    const [of, token] = (sessionStorage.getItem(TOKENS_KEY) ?? '').split(' ');
    return of === code ? token : '';
  } catch {
    return '';
  }
}
function saveToken(code: string, token: string): void {
  try {
    sessionStorage.setItem(TOKENS_KEY, `${code} ${token}`);
  } catch { /* Ohne Speicher klappt nur das Zurückkehren nach dem Neuladen nicht. */ }
}
function forgetToken(code: string): void {
  if (readToken(code)) saveToken('', '');
}
/** Lobby, in der dieser Tab vor dem Neuladen war */
export function lastCode(): string | null {
  try {
    return (sessionStorage.getItem(TOKENS_KEY) ?? '').split(' ')[0] || null;
  } catch {
    return null;
  }
}
