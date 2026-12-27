import { clamp, smoothstep } from '../core/math';
import { noise } from '../core/random';
import type { Place } from '../render/base/layout';
import { db, LEVEL, noiseRms } from './levels';
import { filterNode, gainNode, Glide } from './param';
import { Voices, type Syllable } from './voices';

/** front: der Platz selbst, behind: eine Menüseite davor, away: man fliegt. */
export type Where = 'front' | 'behind' | 'away';

export const PRESENCE: Record<Where, number> = { front: 1, behind: 0.45, away: 0 };

type Rand = () => number;
const between = (rand: Rand, [a, b]: readonly [number, number]) => a + (b - a) * rand();

// --- Zeitplanung, ohne WebAudio ---

export type Bird = 'lark' | 'finch' | 'tit' | 'cuckoo' | 'blackbird' | 'cricket';
export type Happening = Bird | 'winch' | 'tow';
type Track = 'lark' | 'call' | 'blackbird' | 'cricket' | 'visitor';

/** Sekunden bis zum ersten Mal und danach von Beginn zu Beginn, jeweils [von, bis] */
export const FIRST: Record<Track, readonly [number, number]> = {
  lark: [1, 4], call: [3, 9], blackbird: [1, 4], cricket: [0.3, 1], visitor: [18, 45],
};
export const PAUSE: Record<Track, readonly [number, number]> = {
  lark: [14, 30], call: [5, 16], blackbird: [6, 11], cricket: [0.55, 1.1], visitor: [50, 140],
};

/** 0 am Tag, 1 in der Dämmerung */
export const twilight = (hour: number) => smoothstep(17.8, 19.4, hour);

/** Der Wind im Gras, 0.5..1.5 um die 1 herum */
export const breeze = (time: number) => 1 + 0.7 * (noise(11, time * 0.14) - 0.5) + 0.3 * (noise(11, time * 0.6, 1) - 0.5);

export interface Due {
  what: Happening;
  /** Stärke 0..1 */
  level: number;
}

/** Wann am Platz was zu hören ist. */
export class Timetable {
  private next: Record<Track, number> | null = null;

  constructor(private readonly rand: Rand = Math.random) {}

  reset(): void {
    this.next = null;
  }

  due(now: number, hour: number): Due[] {
    const tracks = Object.keys(FIRST) as Track[];
    this.next ??= Object.fromEntries(tracks.map((t) => [t, now + between(this.rand, FIRST[t])])) as Record<Track, number>;
    const out: Due[] = [];
    for (const track of tracks) {
      if (now < this.next[track]) continue;
      // Von jetzt an gerechnet: Versäumtes wird nicht nachgeholt.
      this.next[track] = now + between(this.rand, PAUSE[track]);
      const due = this.pick(track, hour);
      if (due && due.level > 0.05) out.push(due);
    }
    return out;
  }

  private pick(track: Track, hour: number): Due | null {
    const dusk = twilight(hour);
    const day = 1 - dusk;
    const loud = between(this.rand, [0.55, 1]);
    switch (track) {
      case 'lark': return { what: 'lark', level: loud * day };
      case 'call': {
        const kind = this.rand();
        return { what: kind < 0.1 ? 'cuckoo' : kind < 0.6 ? 'finch' : 'tit', level: loud * day };
      }
      case 'blackbird': return dusk > 0.3 ? { what: 'blackbird', level: loud * dusk } : null;
      case 'cricket': return dusk > 0.3 ? { what: 'cricket', level: dusk } : null;
      // Spät am Abend schleppt niemand mehr, die Winde zieht noch.
      case 'visitor': return { what: this.rand() < 0.4 && dusk < 0.7 ? 'tow' : 'winch', level: loud };
    }
  }
}

/** Frühestens so lange nach dem letzten Hinweisgeräusch kommt das nächste. */
export const HOVER_GAP = 0.3;
/** Derselbe Ort meldet sich erst wieder, wenn man ihn so lange verlassen hatte. */
export const HOVER_AGAIN = 0.8;
const HOVER_SETTLE = 0.25;

/** Entscheidet, wann ein Zeigen auf einen Ort zu hören ist. */
export class HoverGate {
  private current: Place | null = null;
  private played: Place | null = null;
  private playedAt = -Infinity;
  private leftAt = -Infinity;
  private quietUntil = -Infinity;

  /** Nach einem Seitenwechsel: Was schon unter der Maus liegt, bleibt still. */
  reset(place: Place | null, now: number): void {
    this.current = this.played = place;
    this.quietUntil = now + HOVER_SETTLE;
  }

  pick(place: Place | null, now: number): Place | null {
    if (place === this.current) return null;
    if (this.current && this.current === this.played) this.leftAt = now;
    this.current = place;
    if (!place || now < this.quietUntil || now - this.playedAt < HOVER_GAP) return null;
    if (place === this.played && now - this.leftAt < HOVER_AGAIN) return null;
    this.played = place;
    this.playedAt = now;
    return place;
  }
}

/** Das Lied der Feldlerche: kurze Motive, die ein paar Mal wiederholt werden, in Strophen. */
export function larkSong(at: number, rand: Rand = Math.random): Syllable[][] {
  const end = at + between(rand, [5, 10]);
  const phrases: Syllable[][] = [];
  let t = at;
  while (t < end) {
    const phrase: Syllable[] = [];
    const until = t + between(rand, [0.9, 2]);
    while (t < until) {
      const from = between(rand, [2600, 5000]);
      const to = clamp(from * between(rand, [0.75, 1.3]), 2400, 5600);
      const length = between(rand, [0.028, 0.065]);
      const gap = between(rand, [0.012, 0.035]);
      for (let i = 2 + Math.floor(rand() * 4); i > 0; i--) {
        phrase.push({ at: t, length, from, to });
        t += length + gap;
      }
    }
    phrases.push(phrase);
    t += between(rand, [0.04, 0.16]);
  }
  return phrases;
}

/** Die übrigen Rufe. Der Kuckuck fehlt hier, er flötet. */
export function birdSong(what: 'finch' | 'tit' | 'blackbird' | 'cricket', at: number, rand: Rand = Math.random): Syllable[] {
  if (what === 'cricket') return [0, 1, 2].map((i) => ({ at: at + i * 0.034, length: 0.022, from: 4350, to: 4300 }));
  if (what === 'finch') {
    // Fallender Triller mit Schlussschnörkel
    const f = between(rand, [3800, 4600]);
    const trill = Array.from({ length: 6 }, (_, i) => ({ at: at + i * 0.09, length: 0.06, from: f - i * 190, to: f * 0.85 - i * 190 }));
    return [...trill, { at: at + 0.58, length: 0.16, from: f * 0.62, to: f * 0.85 }];
  }
  if (what === 'tit') {
    const f = between(rand, [4000, 4700]);
    return Array.from({ length: 6 }, (_, i) => ({ at: at + i * 0.15, length: i % 2 ? 0.1 : 0.08, from: i % 2 ? f * 0.74 : f, to: i % 2 ? f * 0.72 : f * 1.03 }));
  }
  // Amsel: flötend, tiefer und gemächlich, am Ende ein leises Zwitschern
  let t = at;
  const flute = Array.from({ length: 4 + Math.floor(rand() * 4) }, () => {
    const from = between(rand, [1600, 2700]);
    const s = { at: t, length: between(rand, [0.12, 0.28]), from, to: from * between(rand, [0.82, 1.22]) };
    t += s.length + between(rand, [0.03, 0.1]);
    return s;
  });
  const twitter = [0, 1, 2].map((i) => ({ at: t + i * 0.05, length: 0.035, from: 3600 + 300 * i, to: 3200 }));
  return [...flute, ...twitter];
}

// --- Klang ---

const GRASS = { freq: 430, q: 0.7 };
const RUSTLE = { freq: 2600, q: 1 };
const FLAG = { freq: 800, q: 1.2 };
/** Effektivwert der Modulation 0.5 + 0.5 sin */
const FLUTTER_RMS = Math.sqrt(0.375);
/** Metall klingt mit krummen Teiltönen. */
const GATE = [[1, 0.6], [2.32, 0.28], [4.1, 0.12]] as const;
const CLINK = [[1, 0.8], [2.76, 0.2]] as const;

/** Geräusche am Flugplatz: Wind, Vögel, ferner Betrieb und ein leiser Laut je Ort. */
export class AirfieldSound {
  readonly voices: Voices;
  private readonly bus: GainNode;
  private readonly presence: Glide;
  private readonly grass: Glide;
  private readonly rustle: Glide;
  private readonly flag: Glide;
  private readonly flutter: Glide;
  private readonly timetable: Timetable;
  private readonly hover = new HoverGate();
  private where: Where = 'away';

  constructor(
    private readonly ctx: BaseAudioContext, private readonly out: AudioNode, noiseBuffer: AudioBuffer, private readonly rand: Rand = Math.random,
  ) {
    this.voices = new Voices(ctx, noiseBuffer);
    this.timetable = new Timetable(rand);
    this.bus = gainNode(ctx, out);
    this.presence = new Glide(this.bus.gain);

    const source = ctx.createBufferSource();
    source.buffer = noiseBuffer;
    source.loop = true;
    source.start(0, noiseBuffer.duration / 2);
    const layer = ({ freq, q }: { freq: number; q: number }, to: AudioNode) => {
      const gain = gainNode(ctx, to);
      source.connect(filterNode(ctx, gain, 'bandpass', freq, q));
      return new Glide(gain.gain);
    };
    this.grass = layer(GRASS, this.bus);
    this.rustle = layer(RUSTLE, this.bus);
    // Die Wimpel flattern: ein schneller Takt öffnet und schließt das Rauschen.
    const cloth = gainNode(ctx, this.bus, 1);
    const beat = gainNode(ctx, cloth, 0.5);
    this.flag = layer(FLAG, beat);
    const lfo = ctx.createOscillator();
    const depth = ctx.createGain();
    depth.gain.value = 0.5;
    lfo.connect(depth);
    depth.connect(beat.gain);
    lfo.start();
    this.flutter = new Glide(lfo.frequency, 10);
  }

  update(where: Where, hour: number, hot: Place | null, now: number): void {
    if (where !== this.where) this.enter(where, hot, now);
    if (where === 'away') return;

    const gust = breeze(now);
    const rate = this.ctx.sampleRate;
    const level = (dbfs: number, { freq, q }: { freq: number; q: number }) => db(dbfs) / noiseRms('bandpass', freq, rate, q);
    this.grass.to(level(LEVEL.meadow, GRASS) * gust, now, 0.3);
    // Das Rascheln kommt erst mit den Böen.
    this.rustle.to(level(LEVEL.meadow - 9, RUSTLE) * gust ** 2, now, 0.3);
    this.flag.to((level(LEVEL.flag, FLAG) * gust ** 1.5) / FLUTTER_RMS, now, 0.2);
    this.flutter.to(7 + 3 * gust + 4 * noise(12, now * 2.5), now, 0.08);

    for (const due of this.timetable.due(now, hour)) this.play(due, now + 0.05);
    const place = this.hover.pick(where === 'front' ? hot : null, now);
    if (place) this.cue(place, now);
  }

  /** Fenster im Hintergrund: alles Geplante fällt weg, danach beginnt der Plan neu. */
  halt(now: number, fade: number): void {
    this.voices.stopAll(now, fade);
    this.where = 'away';
  }

  private enter(where: Where, hot: Place | null, now: number): void {
    this.presence.to(PRESENCE[where], now, where === 'away' ? 0.3 : 0.6);
    if (where === 'away') this.voices.stopAll(now, 0.3);
    if (this.where === 'away') this.timetable.reset();
    this.hover.reset(hot, now);
    this.where = where;
  }

  private play({ what, level }: Due, at: number): void {
    const { voices, bus, rand } = this;
    if (what === 'winch') {
      // Anziehen, oben halten, auslaufen
      return voices.drone(bus, at, [1, 1.008], [[0, 46, 0], [0.3, 104, 1.4], [6, 122, 2.5], [11, 42, 1.6]], [[0, db(LEVEL.far) * level, 1.3], [11.5, 0, 1.3]], 420);
    }
    if (what === 'tow') {
      // Kommt näher und zieht vorbei, die Tonhöhe sinkt dabei etwas.
      const peak = db(LEVEL.far) * level;
      return voices.drone(bus, at, [1, 1.017], [[0, 86, 0], [11, 77, 2.5]], [[0, peak * 0.4, 3], [7, peak, 3], [15, peak * 0.35, 4], [22, 0, 1.8]], 600);
    }
    if (what === 'lark') {
      for (const phrase of larkSong(at, rand)) voices.chirp(bus, phrase, db(LEVEL.lark) * level * between(rand, [0.55, 1]));
      return;
    }
    if (what === 'cuckoo') {
      for (const [offset, freq] of [[0, 690], [0.36, 550], [1.5, 690], [1.86, 550]]) {
        voices.play(bus, { at: at + offset, freq, level: db(LEVEL.birds - 3) * level, attack: 0.02, hold: 0.14, decay: 0.05 });
      }
      return;
    }
    const base = what === 'cricket' ? LEVEL.cricket : LEVEL.birds;
    voices.chirp(bus, birdSong(what, at, rand), db(base) * level);
  }

  /** Ein kurzer Laut passend zum Ort */
  cue(place: Place, now: number): void {
    const { voices, out } = this;
    const at = now + 0.01;
    const peak = db(LEVEL.hover);
    const tone = (offset: number, freq: number, decay: number, share = 1, extra: Partial<Parameters<Voices['play']>[1]> = {}) =>
      voices.play(out, { at: at + offset, freq, level: peak * share, decay, ...extra });
    const hiss = (offset: number, freq: number, share: number, decay: number) =>
      voices.burst(out, at + offset, 'bandpass', freq, peak * share * 0.5, decay);
    switch (place) {
      case 'free':
        // Holz: zwei dumpfe Klopfer auf den Kartentisch
        tone(0, 235, 0.018, 1.2, { slideTo: 190, wave: 'triangle' });
        tone(0.085, 290, 0.014, 0.8, { slideTo: 240, wave: 'triangle' });
        return hiss(0, 900, 0.5, 0.008);
      case 'school':
        // Kreide: ein langer und ein kurzer Strich
        hiss(0, 3300, 0.9, 0.022);
        hiss(0.09, 3900, 0.6, 0.012);
        return hiss(0.14, 2900, 0.5, 0.01);
      case 'hangar':
        // Metalltor
        tone(0, 318, 0.07, 0.9, { layers: GATE });
        tone(0.03, 471, 0.05, 0.4, { layers: GATE });
        return hiss(0, 1700, 0.45, 0.02);
      case 'fly':
        // Stoff: weiches Streichen über die Bespannung
        hiss(0, 750, 0.8, 0.03);
        hiss(0.045, 1300, 0.6, 0.035);
        return hiss(0.11, 950, 0.4, 0.025);
      case 'badges':
        // Zwei Anstecker klimpern
        tone(0, 2093, 0.05, 0.75, { layers: CLINK });
        return tone(0.06, 2637, 0.06, 0.55, { layers: CLINK });
      case 'tour':
        // Anhänger: hohler Schlag auf die Haube
        tone(0, 165, 0.035, 1.2, { slideTo: 125 });
        tone(0, 352, 0.02, 0.4, { wave: 'triangle' });
        return hiss(0.05, 1200, 0.4, 0.012);
      case 'daily':
        // Ein Magnet schnappt an die Tafel
        hiss(0, 2100, 0.8, 0.006);
        return tone(0.004, 880, 0.02, 0.6, { wave: 'triangle' });
      case 'level':
        // Knacken im Kopfhörer
        hiss(0, 1500, 0.6, 0.006);
        return tone(0.05, 660, 0.03, 0.5, { attack: 0.01 });
    }
  }
}
