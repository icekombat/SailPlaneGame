import { afterEach, describe, expect, it, vi } from 'vitest';
import { Music } from '../src/audio/music';
import { Library, looksLikeAudio, memoryStore, OwnPlayer, playOrder, type TrackStore } from '../src/audio/own-music';
import { clashes, midiToHz } from '../src/audio/score';
import { loadAudio, saveAudio, sliderGain, VARIO_FLOOR, varioGain } from '../src/audio/settings';
import { STYLES, type StyleId } from '../src/audio/styles';
import { acousticTempo } from '../src/audio/styles/acoustic-score';
import { electronicTempo } from '../src/audio/styles/electronic-score';
import type { StylePhrase } from '../src/audio/styles/types';
import { pluckSamples } from '../src/audio/styles/karplus';
import { VARIO_BAND } from '../src/audio/vario';
import { Voices } from '../src/audio/voices';
import { addReport } from '../src/ui/radio';

vi.mock('../src/ui/base', () => ({ placeSigns: () => {} }));

const HOURS = [11, 12, 13.5, 15, 16.5, 17.6, 18, 19, 19.7, 20, 20.5];
const SEEDS = [1, 7, 42, 1234, 987654321];
const NEW = ['acoustic', 'electronic'] as const;

function piece(id: StyleId, seed: number, hour: number, count: number): StylePhrase[] {
  const out: StylePhrase[] = [];
  for (let i = 0; i < count; i++) out.push(STYLES[id].compose(seed, i, hour, out[i - 1]?.chord ?? ''));
  return out;
}
const everywhere = (id: StyleId, check: (p: StylePhrase, hour: number) => void) =>
  SEEDS.forEach((seed) => HOURS.forEach((hour) => piece(id, seed, hour, 25).forEach((p) => check(p, hour))));
/** Alles außer dem Puls hat eine Tonhöhe, die zum Akkord passen muss. */
const tonal = (p: StylePhrase) => p.notes.filter((n) => n.kind !== 'pulse');
const perSecond = (id: StyleId, hour: number) => {
  const all = SEEDS.flatMap((s) => piece(id, s, hour, 40));
  return all.flatMap((p) => p.notes).length / all.reduce((sum, p) => sum + p.seconds, 0);
};

describe.each(NEW)('Stil %s', (id) => {
  it('bleibt unter dem Band des Varios und spielt nur D-Dur', () => {
    everywhere(id, (p) => tonal(p).forEach((n) => {
      expect(midiToHz(n.midi)).toBeGreaterThan(70);
      expect(midiToHz(n.midi)).toBeLessThan(450);
      expect(midiToHz(n.midi)).toBeLessThan(VARIO_BAND.low);
      expect([1, 2, 4, 6, 7, 9, 11]).toContain(n.midi % 12);
    }));
  });

  it('reibt sich nirgends: keine kleine Sekunde oder None gleichzeitig', () => {
    everywhere(id, (p) => {
      const notes = tonal(p);
      // Alle Töne eines Akkords klingen lange nach, darum zählt die ganze Phrase.
      const rubs = notes.find((a) => notes.some((b) => clashes(a.midi, b.midi)));
      if (rubs) throw new Error(`${p.chord}: ${rubs.kind} ${rubs.midi} reibt sich`);
    });
  });

  it('liefert geordnete Noten innerhalb der Phrase', () => {
    everywhere(id, (p) => p.notes.forEach((n, i) => {
      expect(n.at).toBeGreaterThanOrEqual(i ? p.notes[i - 1].at : 0);
      expect(n.at).toBeLessThan(p.seconds);
      expect(n.velocity).toBeGreaterThan(0);
      expect(n.velocity).toBeLessThanOrEqual(1);
      expect(n.length).toBeGreaterThan(0);
    }));
  });

  it('ist je Seed festgelegt und wechselt den Akkord', () => {
    expect(piece(id, 42, 15, 30)).toEqual(piece(id, 42, 15, 30));
    expect(piece(id, 42, 15, 30)).not.toEqual(piece(id, 43, 15, 30));
    for (const hour of HOURS) piece(id, 3, hour, 30).forEach((p, i, all) => i && expect(p.chord).not.toBe(all[i - 1].chord));
  });

  it('wird zum Abend ruhiger', () => {
    expect(perSecond(id, 19)).toBeLessThan(perSecond(id, 15) * 0.8);
    expect(perSecond(id, 20.5)).toBeLessThan(perSecond(id, 12) * 0.5);
    expect(STYLES[id].mood(12).brightness).toBeGreaterThan(STYLES[id].mood(19).brightness);
    expect(STYLES[id].mood(20.5).loudness).toBeLessThan(0.4);
  });
});

describe('Die Stile unterscheiden sich', () => {
  it('in Tempo, Instrumenten und Satzweise', () => {
    for (const hour of [12, 16]) expect(electronicTempo(hour)).toBeGreaterThan(acousticTempo(hour) + 10);
    const kinds = (id: StyleId) => new Set(piece(id, 1, 14, 20).flatMap((p) => p.notes.map((n) => n.kind)));
    expect([...kinds('calm')].sort()).toEqual(['pad', 'pluck']);
    expect([...kinds('acoustic')].sort()).toEqual(['bass', 'melody', 'pick']);
    expect([...kinds('electronic')].sort()).toEqual(['arp', 'bass', 'pulse', 'wash']);
    expect(perSecond('electronic', 14)).toBeGreaterThan(perSecond('calm', 14) * 3);
    expect(perSecond('acoustic', 14)).toBeGreaterThan(perSecond('calm', 14) * 2);
  });

  it('die Melodie bildet Bögen: die Frage steigt, die Antwort fällt', () => {
    for (const p of piece('acoustic', 5, 12, 40).map((phrase, i) => ({ i, notes: phrase.notes.filter((n) => n.kind === 'melody') }))) {
      if (!p.notes.length) continue;
      const rise = p.notes[p.notes.length - 1].midi - p.notes[0].midi;
      if (p.i % 2) expect(rise).toBeLessThanOrEqual(0);
      else expect(rise).toBeGreaterThanOrEqual(0);
    }
  });
});

describe('Gezupfte Saite', () => {
  it.each([73.4, 220, 440])('klingt bei %f Hz in der richtigen Höhe, ohne Sprung am Ende', (freq) => {
    const rate = 24000;
    const s = pluckSamples(freq, rate, 1);
    expect(Math.max(...s.map(Math.abs))).toBeCloseTo(1, 5);
    expect(Math.abs(s[s.length - 1])).toBe(0);
    // Die Periode zeigt sich als beste Übereinstimmung mit sich selbst.
    const match = (lag: number) => {
      let sum = 0;
      for (let i = 4000; i < 16000; i++) sum += s[i] * s[i + lag];
      return sum;
    };
    const around = Math.round(rate / freq);
    let best = around;
    for (let lag = Math.floor(around * 0.9); lag <= Math.ceil(around * 1.1); lag++) if (match(lag) > match(best)) best = lag;
    expect(Math.abs(best - rate / freq)).toBeLessThanOrEqual(1);
    expect(pluckSamples(freq, rate, 1)).toEqual(s);
  });
});

/** Gerade genug Web Audio, um liegen gebliebene Stimmen zu zählen. */
function fakeContext() {
  const state = { now: 0, live: new Set<{ stopAt: number; onended?: () => void }>(), buffers: 0, nodes: 0 };
  const param = () => ({ value: 0, setValueAtTime() {}, setTargetAtTime() {}, cancelScheduledValues() {} });
  const node = () => {
    state.nodes++;
    return { gain: param(), frequency: param(), Q: param(), delayTime: param(), connect: <T>(to: T) => to, disconnect() {} };
  };
  const source = () => {
    const self = Object.assign(node(), {
      stopAt: Infinity,
      start: () => void state.live.add(self),
      stop: (t: number) => void (self.stopAt = t),
    });
    return self;
  };
  const ctx = {
    get currentTime() { return state.now; },
    sampleRate: 8000,
    createGain: node, createBiquadFilter: node, createDelay: node, createOscillator: source, createBufferSource: source,
    createBuffer: (_: number, length: number) => {
      state.buffers++;
      const data = new Float32Array(length);
      return { duration: length / 24000, getChannelData: () => data };
    },
  } as unknown as BaseAudioContext;
  const advance = (dt: number) => {
    state.now += dt;
    for (const s of state.live) {
      if (s.stopAt > state.now) continue;
      state.live.delete(s);
      s.onended?.();
    }
  };
  return { ctx, state, advance };
}

describe('Abspielen', () => {
  it.each(['calm', 'acoustic', 'electronic'] as const)('sammelt bei %s keine Knoten an', (id) => {
    const { ctx, state, advance } = fakeContext();
    const voices = new Voices(ctx, {} as AudioBuffer);
    const music = new Music(ctx, {} as AudioNode, voices, id);
    let early = 0;
    let late = 0;
    for (let i = 0; i < 600 * 20; i++) {
      music.update(14, 1, state.now);
      advance(0.05);
      if (i < 1200) early = Math.max(early, voices.count);
      else late = Math.max(late, voices.count);
    }
    expect(early).toBeGreaterThan(1);
    expect(late).toBeLessThan(40);
    expect(state.live.size).toBeLessThan(100);
    // Jede Saite wird nur einmal berechnet.
    expect(state.buffers).toBeLessThan(30);
    music.setStyle(null, state.now);
    advance(30);
    expect(voices.count).toBe(0);
  });
});

describe('Regler', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('lassen das Vario nie verstummen', () => {
    expect(sliderGain(0)).toBe(0);
    expect(varioGain(0)).toBe(VARIO_FLOOR);
    expect(varioGain(1)).toBe(1);
    expect(VARIO_FLOOR).toBeGreaterThanOrEqual(0.5);
  });

  it('werden gespeichert, Unsinn fällt auf den Anfang zurück', () => {
    const stored = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (k: string) => stored.get(k) ?? null, setItem: (k: string, v: string) => stored.set(k, v) });
    expect(loadAudio()).toEqual({ choice: 'calm', music: 1, effects: 1, shuffle: false });
    saveAudio({ choice: 'electronic', music: 0.4, effects: 0, shuffle: true });
    expect(loadAudio()).toEqual({ choice: 'electronic', music: 0.4, effects: 0, shuffle: true });
    stored.set('sailplane.audio', JSON.stringify({ choice: 'metal', music: 7, effects: 'laut' }));
    expect(loadAudio()).toEqual({ choice: 'calm', music: 1, effects: 1, shuffle: false });
  });
});

describe('Eigene Musik', () => {
  const file = (name: string, type = 'audio/mpeg', size = 10) => ({ name, type, size }) as File;

  it('erkennt Tondateien', () => {
    expect(looksLikeAudio(file('a.mp3', ''))).toBe(true);
    expect(looksLikeAudio(file('lied', 'audio/ogg'))).toBe(true);
    expect(looksLikeAudio(file('brief.pdf', 'application/pdf'))).toBe(false);
  });

  it('spielt der Reihe nach oder gemischt, jeden Titel einmal', () => {
    const ids = [1, 2, 3, 4, 5];
    expect(playOrder(ids, false, () => 0.5)).toEqual(ids);
    const mixed = playOrder(ids, true, () => 0);
    expect(mixed).not.toEqual(ids);
    expect([...mixed].sort()).toEqual(ids);
  });

  it('meldet kaputte Dateien und vollen Speicher, ohne die übrigen zu verlieren', async () => {
    const store = memoryStore();
    const full: TrackStore = {
      ...store,
      put: (track) => (track.name === 'groß' ? Promise.reject(new DOMException('voll', 'QuotaExceededError')) : store.put(track)),
    };
    const library = new Library(async () => full, async (blob) => (blob as File).name !== 'kaputt.mp3');
    const result = await library.add([file('eins.mp3'), file('kaputt.mp3'), file('groß.mp3'), file('leer.mp3', 'audio/mpeg', 0), file('zwei.ogg')]);
    expect(result).toEqual({ added: 2, broken: ['kaputt.mp3', 'leer.mp3'], full: ['groß.mp3'], temporary: false });
    expect(library.tracks.map((t) => t.name)).toEqual(['eins', 'zwei']);
    expect(addReport(result)).toContain('Kein Platz');
    expect(addReport(result)).toContain('„kaputt.mp3“');
    await library.remove(library.tracks[0].id);
    expect(library.tracks.map((t) => t.name)).toEqual(['zwei']);
    expect(await store.all()).toHaveLength(1);
  });

  it('behält die Titel für die Sitzung, wenn der Browser nichts speichert', async () => {
    const library = new Library(() => Promise.reject(new Error('gesperrt')), async () => true);
    const result = await library.add([file('eins.mp3')]);
    expect(result).toMatchObject({ added: 1, temporary: true });
    expect(addReport(result)).toContain('nichts speichern');
  });

  it('springt über Titel, die beim Abspielen scheitern, und gibt bei lauter kaputten auf', async () => {
    const elements: Array<{ src: string; paused: boolean; onerror?: () => void; onended?: () => void }> = [];
    vi.stubGlobal('Audio', class {
      src = '';
      paused = true;
      play = async () => void (this.paused = false);
      pause = () => void (this.paused = true);
      removeAttribute = () => void (this.src = '');
      constructor() { elements.push(this); }
    });
    vi.stubGlobal('URL', { createObjectURL: () => 'blob:x', revokeObjectURL: () => {} });
    const library = new Library(async () => memoryStore(), async () => true);
    await library.add([file('a.mp3'), file('b.mp3')]);
    const player = new OwnPlayer(library);
    player.attach(() => {});
    player.want(true);
    const [element] = elements;
    expect(player.playing?.name).toBe('a');
    element.paused = true;
    element.onended!();
    expect(player.playing?.name).toBe('b');
    element.onerror!();
    expect(player.playing?.name).toBe('a');
    element.onerror!();
    expect(player.playing).toBeNull();
    vi.unstubAllGlobals();
  });
});
