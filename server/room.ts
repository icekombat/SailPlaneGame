import {
  COUNTDOWN_MS, FIRST_SETTINGS, GRACE_MS, IDLE_MS, MAX_PLAYERS, QUIET_MS, readMessage, ROUND_MS, SILENCE_MS,
  type LobbyState, type Refusal, type Round, type Score, type Settings, type ToClient, type ToServer,
} from '../src/net/protocol.ts';

/** Eine Verbindung zu einem Browser. Woher sie kommt, weiß nur die Hülle (local.ts oder worker.ts). */
export interface Line {
  send(text: string): void;
  close(): void;
}

interface Player {
  id: number;
  token: string;
  name: string;
  color: number;
  line: Line | null;
  /** Wann die Verbindung abriss */
  lostAt: number;
  /** Wann zuletzt etwas von diesem Spieler kam */
  heardAt: number;
  flying: boolean;
  score: Score | null;
  out: boolean;
  /** Verbrauchtes Kontingent an Nachrichten und wann es zuletzt zurückging */
  spent: number;
  spentAt: number;
}

/** Dauerhaft erlaubte Nachrichten je Sekunde und wie viele auf einmal kommen dürfen */
const RATE = { perSecond: 25, burst: 60 };

/**
 * Regeln einer Lobby, ohne Netz und ohne eigene Uhr. Zeit und Zufall kommen von außen,
 * so läuft dieselbe Lobby im Test, auf dem eigenen Rechner und bei Cloudflare.
 */
export class Room {
  private players: Player[] = [];
  private readonly byLine = new Map<Line, Player>();
  /** Verbunden, aber noch nicht angemeldet, und seit wann */
  private readonly strangers = new Map<Line, number>();
  private nextId = 1;
  private host = 0;
  private version = '';
  private settings: Settings = FIRST_SETTINGS;
  private round: Round | null = null;
  private running = false;
  private usedAt = 0;

  constructor(private readonly now: () => number, private readonly random: () => number, private readonly token: () => string) {}

  private get empty(): boolean {
    return this.players.length === 0;
  }

  /** Niemand mehr da, auch niemand, der sich gerade anmeldet oder dessen Platz noch frei gehalten wird */
  get deserted(): boolean {
    return this.empty && this.strangers.size === 0;
  }

  /** Eine neue Verbindung. Danach muss sie sich anmelden. */
  open(line: Line): void {
    this.strangers.set(line, this.now());
  }

  receive(line: Line, raw: unknown): void {
    const player = this.byLine.get(line);
    if (player) player.heardAt = this.now();
    if (player && !this.mayTalk(player)) return;
    const message = readMessage(raw);
    if (!message) return;
    if (message.t === 'join') return player ? undefined : this.join(line, message);
    if (message.t === 'clock') return this.tell(line, { t: 'clock', sent: message.sent, server: this.now() });
    if (player) this.handle(player, message);
  }

  private mayTalk(p: Player): boolean {
    const now = this.now();
    p.spent = Math.max(0, p.spent - ((now - p.spentAt) / 1000) * RATE.perSecond) + 1;
    p.spentAt = now;
    return p.spent <= RATE.burst;
  }

  private join(line: Line, m: Extract<ToServer, { t: 'join' }>): void {
    const known = m.token ? this.players.find((p) => p.token === m.token) : undefined;
    if (known) return this.resume(known, line, m);
    if (this.empty && !m.create) return this.refuse(line, 'unknown');
    if (!this.empty && m.create) return this.refuse(line, 'taken');
    if (this.empty) {
      this.version = m.version;
      this.settings = FIRST_SETTINGS;
      this.round = null;
      this.running = false;
    }
    // Sonst flögen zwei Fassungen des Spiels durch verschiedene Luft.
    if (m.version !== this.version) return this.refuse(line, 'version');
    if (this.players.length >= MAX_PLAYERS) return this.refuse(line, 'full');
    const colors = new Set(this.players.map((p) => p.color));
    const player: Player = {
      id: this.nextId++, token: this.token(), name: this.freeName(m.name), color: [0, 1, 2, 3, 4, 5, 6, 7].find((c) => !colors.has(c)) ?? 0,
      line, lostAt: 0, heardAt: this.now(), flying: false, score: null, out: false, spent: 0, spentAt: this.now(),
    };
    this.players.push(player);
    if (!this.host) this.host = player.id;
    this.welcome(player, line);
  }

  private resume(p: Player, line: Line, m: Extract<ToServer, { t: 'join' }>): void {
    if (p.line && p.line !== line) {
      this.byLine.delete(p.line);
      p.line.close();
    }
    p.line = line;
    // Nach dem Neuladen gibt es den eigenen Flug nicht mehr. Von vorn anzufangen wäre unfair.
    if (this.running && p.flying && !p.score && m.flying !== this.round!.number) p.out = true;
    this.welcome(p, line);
  }

  private welcome(p: Player, line: Line): void {
    this.usedAt = p.heardAt = this.now();
    this.strangers.delete(line);
    this.byLine.set(line, p);
    this.tell(line, { t: 'welcome', id: p.id, token: p.token });
    this.settle();
  }

  /** Zwei gleiche Namen bekommen eine Nummer. */
  private freeName(name: string): string {
    const taken = new Set(this.players.map((p) => p.name));
    if (!taken.has(name)) return name;
    for (let n = 2; ; n++) if (!taken.has(`${name} ${n}`)) return `${name} ${n}`;
  }

  private handle(p: Player, m: Exclude<ToServer, { t: 'join' | 'clock' }>): void {
    if (m.t === 'pose') return this.pose(p, m.round, m.pose);
    this.usedAt = this.now();
    const mine = this.running && 'round' in m && m.round === this.round!.number && p.flying && !p.score && !p.out;
    switch (m.t) {
      case 'settings':
        if (p.id !== this.host || this.running) return;
        this.settings = m.settings;
        break;
      case 'start':
        if (p.id !== this.host || this.running) return;
        this.start();
        break;
      case 'finish':
        // Doppelte Meldungen und solche aus alten Runden zählen nicht.
        if (!mine) return;
        p.score = m.score;
        break;
      case 'quit':
        if (!mine) return;
        p.out = true;
        break;
      case 'kick': {
        const other = this.players.find((o) => o.id === m.id);
        if (p.id !== this.host || !other || other === p) return;
        if (other.line) this.refuse(other.line, 'kicked');
        this.remove(other);
        break;
      }
      case 'leave':
        p.line?.close();
        this.remove(p);
        break;
    }
    this.settle();
  }

  private pose(p: Player, round: number, pose: number[]): void {
    if (!this.running || round !== this.round!.number || !p.flying || p.out) return;
    const text = JSON.stringify({ t: 'pose', id: p.id, round, pose } satisfies ToClient);
    for (const other of this.players) if (other !== p) other.line?.send(text);
  }

  private start(): void {
    this.running = true;
    this.round = {
      number: (this.round?.number ?? 0) + 1,
      seed: Math.floor(this.random() * 1e9),
      settings: this.settings,
      startAt: this.now() + COUNTDOWN_MS,
    };
    for (const p of this.players) {
      p.flying = !!p.line;
      p.score = null;
      p.out = false;
    }
  }

  private remove(p: Player): void {
    if (p.line) this.byLine.delete(p.line);
    this.players = this.players.filter((o) => o !== p);
  }

  /** Die Verbindung ist weg. Der Platz bleibt noch eine Weile frei. */
  lost(line: Line): void {
    this.strangers.delete(line);
    const p = this.byLine.get(line);
    this.byLine.delete(line);
    if (!p || p.line !== line) return;
    p.line = null;
    p.lostAt = this.now();
    this.settle();
  }

  /** Etwa einmal je Sekunde aufrufen. */
  tick(): void {
    const now = this.now();
    let changed = false;
    for (const [line, since] of [...this.strangers]) if (now - since > SILENCE_MS) {
      line.close();
      this.strangers.delete(line);
    }
    for (const p of [...this.players]) {
      // Wer plötzlich verschwindet, meldet sich nicht ab.
      const flies = this.running && p.flying && !p.score && !p.out;
      if (p.line && now - p.heardAt > (flies ? SILENCE_MS : QUIET_MS)) {
        const { line } = p;
        line.close();
        this.lost(line);
      }
      if (p.line || now - p.lostAt < GRACE_MS) continue;
      // Wer gewertet ist, bleibt bis zum Ende der Runde in der Tabelle.
      if (this.running && p.flying) {
        if (!p.score && !p.out) changed = p.out = true;
      } else {
        this.remove(p);
        changed = true;
      }
    }
    if (this.running && now > this.round!.startAt + ROUND_MS) {
      for (const p of this.players) if (p.flying && !p.score) p.out = true;
      changed = true;
    }
    if (!this.running && now - this.usedAt > IDLE_MS) {
      for (const p of [...this.players]) {
        if (p.line) this.refuse(p.line, 'idle');
        this.remove(p);
      }
      return;
    }
    if (changed) this.settle();
  }

  /** Zieht nach jeder Änderung die Folgen und sagt allen Bescheid. */
  private settle(): void {
    if (this.running && this.players.every((p) => !p.flying || p.score || p.out)) this.running = false;
    // Geht die Leitung, übernimmt, wer am längsten da ist. Kurz neu laden kostet sie nicht.
    if (!this.players.some((p) => p.id === this.host)) this.host = (this.players.find((p) => p.line) ?? this.players[0])?.id ?? 0;
    const lobby: LobbyState = {
      phase: this.running ? 'flight' : 'waiting',
      host: this.host,
      settings: this.settings,
      round: this.round,
      players: this.players.map(({ id, name, color, line, flying, score, out }) => ({ id, name, color, here: !!line, flying, score, out })),
    };
    for (const p of this.players) if (p.line) this.tell(p.line, { t: 'lobby', lobby });
  }

  private refuse(line: Line, why: Refusal): void {
    this.tell(line, { t: 'refused', why });
    line.close();
  }

  private tell(line: Line, message: ToClient): void {
    line.send(JSON.stringify(message));
  }
}
