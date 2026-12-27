import type { Game } from '../core/game';
import { lerp } from '../core/math';

/** Aufgezeichneter Flug. Der Inhalt ist Sache dieses Moduls, `points` ist die erreichte Wertung. */
export interface GhostTrack {
  points: number;
  data: number[];
  /** Aufschrift am Flugzeug, wenn es nicht der beste eigene Flug ist */
  name?: string;
  /** Vergleichsflugzeug einer Lektion: Am Bildrand steht sein Name, Entfernungen zeigt die Lektion selbst. */
  rival?: boolean;
}

export interface GhostPose {
  x: number;
  alt: number;
  heading: number;
  pitch: number;
  bank: number;
}

const FORMAT = 1;
/** Proben je Sekunde */
export const PER_SECOND = 8;
/** Danach endet die Aufzeichnung, damit ein endloser Flug nicht den Speicher füllt. */
const MAX_SAMPLES = 480 * PER_SECOND;
const TURN = 2 * Math.PI;

/** Reihenfolge und Auflösung der Werte: Dezimeter und Hundertstel Bogenmaß */
const FIELDS = [['x', 10], ['alt', 10], ['heading', 100], ['pitch', 100], ['bank', 100]] as const;
/** Formatnummer und Nummer der ersten Probe, danach je Probe die Änderung aller Werte */
const HEADER = 2;

const poseOf = ({ x, alt, heading, pitch, bank }: GhostPose): GhostPose => ({ x, alt, heading, pitch, bank });
/** Winkeländerung auf dem kurzen Weg */
const shortWay = (d: number) => d - TURN * Math.round(d / TURN);

/** Schreibt einen Flug mit. Nach jedem Simulationsschritt `record()` aufrufen. */
export class GhostRecorder {
  private readonly data: number[];
  private readonly last = FIELDS.map(() => 0);
  private previous: GhostPose;
  private time: number;
  private tick: number;
  private left = MAX_SAMPLES;

  constructor(private readonly game: Game) {
    const { time, glider } = game.state;
    this.time = time;
    this.previous = poseOf(glider);
    this.tick = Math.ceil(time * PER_SECOND);
    this.data = [FORMAT, this.tick];
  }

  record(): void {
    const { time, glider } = this.game.state;
    if (time <= this.time) return;
    // Zwischen den Schritten interpolieren, damit die Proben exakt im Zeitraster liegen.
    for (; this.left > 0 && this.tick <= time * PER_SECOND; this.tick++, this.left--) {
      this.push(glider, (this.tick / PER_SECOND - this.time) / (time - this.time));
    }
    this.time = time;
    this.previous = poseOf(glider);
  }

  finish(points: number): GhostTrack {
    this.left = 0;
    return { points, data: this.data };
  }

  private push(now: GhostPose, t: number): void {
    const from = this.previous;
    FIELDS.forEach(([name, scale], i) => {
      const step = name === 'heading' ? shortWay(now.heading - from.heading) : now[name] - from[name];
      const value = Math.round((from[name] + step * t) * scale);
      // `| 0` macht aus -0 eine 0, die JSON unverändert übersteht.
      this.data.push((value - this.last[i]) | 0);
      this.last[i] = value;
    });
  }
}

/** Baut einen Geist aus fertigen Lagen, eine je Probe ab Spielzeit 0. */
export function ghostFrom(poses: readonly GhostPose[], points: number, name: string): GhostTrack {
  const data = [FORMAT, 0];
  const last = FIELDS.map(() => 0);
  for (const pose of poses.slice(0, MAX_SAMPLES)) {
    FIELDS.forEach(([field, scale], i) => {
      const value = Math.round(pose[field] * scale);
      data.push((value - last[i]) | 0);
      last[i] = value;
    });
  }
  return { points, data, name };
}

type Decoded = { start: number; count: number } & Record<keyof GhostPose, Float64Array>;
const decoded = new WeakMap<number[], Decoded | null>();

function decode({ data }: GhostTrack): Decoded | null {
  if (!Array.isArray(data)) return null;
  let d = decoded.get(data);
  if (d === undefined) decoded.set(data, (d = unpack(data)));
  return d;
}

function unpack(data: number[]): Decoded | null {
  const count = (data.length - HEADER) / FIELDS.length;
  if (data[0] !== FORMAT || !Number.isInteger(count) || count < 2 || data[1] < 0 || !data.every(Number.isSafeInteger)) return null;
  const column = (i: number) => {
    let sum = 0;
    return Float64Array.from({ length: count }, (_, k) => (sum += data[HEADER + k * FIELDS.length + i]) / FIELDS[i][1]);
  };
  const [x, alt, heading, pitch, bank] = FIELDS.map((_, i) => column(i));
  // Fortlaufend statt bei 2π umspringend, dann genügt später einfaches Interpolieren.
  for (let k = 1; k < count; k++) heading[k] = heading[k - 1] + shortWay(heading[k] - heading[k - 1]);
  return { start: data[1], count, x, alt, heading, pitch, bank };
}

/** Wo der Geist zur Spielzeit `time` ist, null nach seinem Flugende. */
export function sampleGhost(track: GhostTrack, time: number): GhostPose | null {
  const d = decode(track);
  if (!d) return null;
  const at = time * PER_SECOND - d.start;
  if (!(at >= 0 && at <= d.count - 1)) return null;
  const i = Math.min(d.count - 2, Math.floor(at));
  const t = at - i;
  const line = (v: Float64Array) => lerp(v[i], v[i + 1], t);
  // Catmull-Rom, damit der Geist an den Proben nicht ruckt.
  const spline = (v: Float64Array) => {
    const [b, c] = [v[i], v[i + 1]];
    const a = i > 0 ? v[i - 1] : 2 * b - c;
    const e = i + 2 < d.count ? v[i + 2] : 2 * c - b;
    return b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - e + t * (3 * (b - c) + e - a)));
  };
  const heading = line(d.heading) % TURN;
  return { x: spline(d.x), alt: spline(d.alt), heading: heading < 0 ? heading + TURN : heading, pitch: line(d.pitch), bank: line(d.bank) };
}

const KEEP = 12;
/** Geister aus der Luft vor der Umstellung fliegen nicht mehr mit, sie machen nur noch Platz. */
const OLD_PREFIX = 'sailplane.ghost:';
const PREFIX = 'sailplane.ghost2:';
/** Liste der Strecken, die zuletzt benutzte zuerst */
const INDEX = 'sailplane.ghosts2';

function storage(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

function parse(text: string | null): unknown {
  try {
    return JSON.parse(text ?? 'null');
  } catch {
    return null;
  }
}

function read(store: Storage, route: string): GhostTrack | null {
  const found = parse(store.getItem(PREFIX + route)) as Partial<GhostTrack> | null;
  if (!found || !Number.isFinite(found.points)) return null;
  const track: GhostTrack = { points: found.points!, data: found.data! };
  return decode(track) ? track : null;
}

function routes(store: Storage): string[] {
  const index = parse(store.getItem(INDEX));
  const list = new Set<string>();
  if (Array.isArray(index)) for (const r of index) if (typeof r === 'string') list.add(r);
  // Auch Flüge finden, die nach einem Schaden in der Liste fehlen, sonst blieben sie ewig liegen.
  for (let i = 0; i < store.length; i++) {
    const key = store.key(i);
    if (key?.startsWith(PREFIX)) list.add(key.slice(PREFIX.length));
  }
  return [...list];
}

/** Merkt sich die Strecke als zuletzt benutzt und wirft die ältesten hinaus. */
function touch(store: Storage, route: string): void {
  const list = [route, ...routes(store).filter((r) => r !== route)];
  for (const old of list.splice(KEEP)) store.removeItem(PREFIX + old);
  store.setItem(INDEX, JSON.stringify(list));
}

/** Schreibt und opfert bei vollem Speicher die ältesten anderen Flüge. */
function write(store: Storage, route: string, text: string): boolean {
  const others = routes(store).filter((r) => r !== route);
  const stale = Array.from({ length: store.length }, (_, i) => store.key(i)).filter((key) => key?.startsWith(OLD_PREFIX));
  for (;;) {
    try {
      store.setItem(PREFIX + route, text);
      return true;
    } catch {
      const outdated = stale.pop();
      const oldest = outdated ? null : others.pop();
      if (oldest === undefined) return false;
      store.removeItem(outdated ?? PREFIX + oldest);
    }
  }
}

/** `route` benennt Strecke und Wetter eindeutig. */
export function loadGhost(route: string): GhostTrack | null {
  const store = storage();
  if (!store) return null;
  let track: GhostTrack | null = null;
  try {
    track = read(store, route);
    if (track) touch(store, route);
  } catch {
    // Ohne funktionierenden Speicher fliegt eben kein Geist mit.
  }
  return track;
}

/** Speichert nur, wenn der Flug besser war. Liefert true bei neuer Bestleistung. */
export function saveGhost(route: string, track: GhostTrack): boolean {
  const store = storage();
  if (!store || !Number.isFinite(track.points) || !decode(track)) return false;
  let saved = false;
  try {
    const best = read(store, route);
    if (best && best.points >= track.points) return false;
    saved = write(store, route, JSON.stringify({ points: track.points, data: track.data }));
    if (saved) touch(store, route);
  } catch {
    // Der Flug zählt trotzdem, nur die Liste ließ sich nicht schreiben.
  }
  return saved;
}
