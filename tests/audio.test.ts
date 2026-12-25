import { afterEach, describe, expect, it, vi } from 'vitest';
import { surroundings, MAX_HISS, MAX_WIND } from '../src/audio/ambience';
import { Sound } from '../src/audio/audio';
import { db, LEVEL, noiseRms } from '../src/audio/levels';
import { clashes, composePhrase, midiToHz, moodAt, type Phrase } from '../src/audio/score';
import { BeepClock, climbLevel, climbPitch, climbRate, sinkAmount, sinkPitch, VARIO_BAND, VARIO_PARTIALS, varioMode, type Edge } from '../src/audio/vario';
import { LEVEL_IDS, LEVELS } from '../src/config/levels';
import { TUNING } from '../src/config/tuning';
import { Game } from '../src/core/game';
import { NO_CONTROLS } from '../src/core/state';

const HOURS = [11, 12, 13.5, 15, 16.5, 18, 19, 20, 20.5];
const SEEDS = [1, 7, 42, 1234, 987654321];

function piece(seed: number, hour: number, count: number): Phrase[] {
  const out: Phrase[] = [];
  for (let i = 0; i < count; i++) out.push(composePhrase(seed, i, hour, out[i - 1]?.chord));
  return out;
}
const everywhere = (check: (p: Phrase, hour: number) => void) =>
  SEEDS.forEach((seed) => HOURS.forEach((hour) => piece(seed, hour, 40).forEach((p) => check(p, hour))));
const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;
const plucks = (hour: number) => SEEDS.flatMap((s) => piece(s, hour, 60)).flatMap((p) => p.notes.filter((n) => n.kind === 'pluck'));
const perMinute = (hour: number) => (plucks(hour).length / SEEDS.length / 60 / moodAt(hour).seconds) * 60;

describe('Musik', () => {
  it('bleibt hörbar, unter 450 Hz und damit unter dem Vario', () => {
    expect(VARIO_BAND.low).toBeGreaterThan(500);
    everywhere((p) => p.notes.forEach((n) => {
      expect(midiToHz(n.midi)).toBeGreaterThan(70);
      expect(midiToHz(n.midi)).toBeLessThan(450);
    }));
  });

  it('spielt nur Töne aus D-Dur und reibt sich nicht am Akkord', () => {
    everywhere((p) => {
      const chord = p.notes.filter((n) => n.kind === 'pad').map((n) => n.midi);
      p.notes.forEach((n) => {
        expect([1, 2, 4, 6, 7, 9, 11]).toContain(n.midi % 12);
        if (n.kind === 'pluck') expect(chord.some((c) => clashes(c, n.midi))).toBe(false);
      });
    });
  });

  it('liefert zeitlich geordnete Noten innerhalb der Phrase', () => {
    everywhere((p) => p.notes.forEach((n, i) => {
      expect(n.at).toBeGreaterThanOrEqual(i ? p.notes[i - 1].at : 0);
      expect(n.at).toBeLessThan(p.seconds);
      expect(n.velocity).toBeGreaterThan(0);
      expect(n.velocity).toBeLessThanOrEqual(1);
      expect(n.length).toBeGreaterThan(0);
    }));
  });

  it('ist je Seed festgelegt, aber keine kurze Schleife', () => {
    expect(piece(42, 15, 30)).toEqual(piece(42, 15, 30));
    expect(piece(42, 15, 30)).not.toEqual(piece(43, 15, 30));
    const phrases = piece(42, 15, 30);
    expect(new Set(phrases.map((p) => JSON.stringify(p.notes))).size).toBe(30);
    phrases.forEach((p, i) => i && expect(p.chord).not.toBe(phrases[i - 1].chord));
  });

  it('folgt der Tageszeit', () => {
    const pitch = (hour: number) => mean(plucks(hour).map((n) => n.midi));
    expect(pitch(11.5)).toBeGreaterThan(pitch(18.8) + 2);
    expect(perMinute(12)).toBeLessThan(perMinute(16));
    expect(perMinute(19)).toBeLessThan(perMinute(16) * 0.6);
    expect(perMinute(20.5)).toBeLessThan(perMinute(12) * 0.35);
    expect(moodAt(12).brightness).toBeGreaterThan(moodAt(19).brightness);
    expect(moodAt(19).seconds).toBeGreaterThan(moodAt(16).seconds);
    expect(moodAt(20.5).loudness).toBeLessThan(0.2);
  });
});

describe('Vario', () => {
  const climbs = Array.from({ length: 60 }, (_, i) => 4 + i * 5);

  it('steigt mit dem Steigen stetig in Höhe und Takt, ohne je anzuschlagen', () => {
    for (let i = 1; i < climbs.length; i++) {
      expect(climbPitch(climbs[i])).toBeGreaterThan(climbPitch(climbs[i - 1]));
      expect(climbRate(climbs[i])).toBeGreaterThan(climbRate(climbs[i - 1]));
    }
    climbs.forEach((v) => {
      expect(climbPitch(v)).toBeGreaterThanOrEqual(VARIO_BAND.low);
      expect(climbPitch(v)).toBeLessThan(VARIO_BAND.high);
    });
    // Im üblichen Bereich sind schon 10 Einheiten (0,5 m/s) rund ein Halbton oder mehr.
    for (let v = 10; v <= 80; v += 10) expect(12 * Math.log2(climbPitch(v + 10) / climbPitch(v))).toBeGreaterThan(0.9);
  });

  it('brummt nur bei starkem Sinken, tiefer je stärker', () => {
    expect(varioMode(-30, 'off')).toBe('off');
    expect(varioMode(-60, 'off')).toBe('sink');
    expect(varioMode(3, 'off')).toBe('off');
    expect(varioMode(3, 'climb')).toBe('climb');
    expect(sinkAmount(-45)).toBe(0);
    expect(sinkAmount(-100)).toBe(1);
    expect(sinkPitch(-150)).toBeLessThan(sinkPitch(-60));
    expect(sinkPitch(-30)).toBeLessThan(VARIO_BAND.low);
  });

  /** Lässt die Taktuhr mit ungleichmäßigen Bildern laufen. */
  function run(seconds: number, frame: (i: number) => number, rate: (t: number) => number): Edge[] {
    const clock = new BeepClock();
    const edges: Edge[] = [];
    for (let t = 0, i = 0; t < seconds; t += frame(i++)) {
      for (const e of clock.due(t, 0.027, rate(t))) {
        expect(e.at).toBeGreaterThanOrEqual(t);
        expect(e.at - t).toBeLessThan(0.03);
        edges.push(e);
      }
    }
    return edges;
  }

  it('hält den Takt trotz ungleichmäßiger Bilder genau', () => {
    const starts = run(10, (i) => 0.008 + 0.016 * ((i * 7) % 10) / 10, () => 6).filter((e) => e.on);
    expect(starts[0].at).toBe(0);
    for (let i = 1; i < starts.length; i++) expect(starts[i].at - starts[i - 1].at).toBeCloseTo(1 / 6, 6);
  });

  it('trennt die Töne auch bei sprunghaftem Steigen und ruckelnden Bildern', () => {
    for (const frame of [1 / 60, 1 / 9]) {
      const edges = run(20, () => frame, (t) => (Math.sin(t * 9) > 0 ? 10.4 : 2.6));
      edges.forEach((e, i) => {
        expect(e.on).toBe(i % 2 === 0);
        if (i && e.on) expect(e.at - edges[i - 1].at).toBeGreaterThan(0.028);
        if (i) expect(e.at).toBeGreaterThanOrEqual(edges[i - 1].at);
      });
    }
  });
});

describe('Mischung', () => {
  /** Rauschen erreicht selten mehr als das Vierfache seines Effektivwerts. */
  const CREST = 4;
  const noise = Math.hypot(db(LEVEL.wind) * MAX_WIND, db(LEVEL.hiss) * MAX_HISS, db(LEVEL.brakes), db(LEVEL.rain));

  it('bleibt im schlimmsten Fall unter 0 dBFS', () => {
    // Flächen überlappen beim Akkordwechsel, Zupftöne im Echo.
    const music = 3 * 1.3 * db(LEVEL.pad) + 3 * 1.35 * db(LEVEL.pluck);
    const flying = db(LEVEL.vario) + 3 * db(LEVEL.signal) + music + CREST * noise + db(LEVEL.nature);
    expect(flying).toBeLessThan(1);
    const crash = db(LEVEL.thud) + CREST * Math.hypot(noise, db(-24), db(-34)) + music;
    expect(crash).toBeLessThan(1);
  });

  it('lässt das Vario klar über allem stehen', () => {
    const wave = (t: number) => VARIO_PARTIALS.reduce<number>((sum, a, k) => sum + a * Math.sin(k * t), 0);
    const samples = Array.from({ length: 2000 }, (_, i) => wave((i / 2000) * 2 * Math.PI));
    const peak = Math.max(...samples);
    const rms = Math.sqrt(mean(samples.map((s) => (s / peak) ** 2)));
    for (let v = 4; v < 300; v += 10) {
      const beep = climbLevel(v) * rms;
      expect(beep).toBeGreaterThan(noise * 1.3);
      expect(climbLevel(v)).toBeGreaterThan(2 * db(LEVEL.pluck));
    }
  });

  it('berechnet die Stärke gefilterten Rauschens richtig', () => {
    const rate = 48000;
    const measure = (type: 'bandpass' | 'lowpass', f: number, q: number) => {
      const w = (2 * Math.PI * f) / rate;
      const alpha = Math.sin(w) / (2 * q);
      const cos = Math.cos(w);
      const b = type === 'bandpass' ? [alpha, 0, -alpha] : [(1 - cos) / 2, 1 - cos, (1 - cos) / 2];
      let [x1, x2, y1, y2, sum, r] = [0, 0, 0, 0, 0, 1];
      const n = 400000;
      for (let i = 0; i < n; i++) {
        r = (r * 48271) % 2147483647;
        const x = (r / 2147483647) * 2 - 1;
        const y = (b[0] * x + b[1] * x1 + b[2] * x2 + 2 * cos * y1 - (1 - alpha) * y2) / (1 + alpha);
        [x2, x1, y2, y1] = [x1, x, y1, y];
        sum += y * y;
      }
      return Math.sqrt(sum / n);
    };
    const ratio = (a: number, b: number) => Math.abs(20 * Math.log10(a / b));
    expect(ratio(measure('bandpass', 300, 0.8), noiseRms('bandpass', 300, rate, 0.8))).toBeLessThan(1);
    expect(ratio(measure('bandpass', 3400, 0.8), noiseRms('bandpass', 3400, rate, 0.8))).toBeLessThan(1.5);
    expect(ratio(measure('lowpass', 260, Math.SQRT1_2), noiseRms('lowpass', 260, rate))).toBeLessThan(1);
  });
});

describe('Umgebung', () => {
  it('wird mit der Fahrt lauter und regnet nur im Schauer', () => {
    const game = new Game(5, 'showers');
    const s = game.state;
    s.phase = 'flying';
    s.glider.alt = 900;
    let last = -1;
    for (let speed = 250; speed <= TUNING.flight.bestSpeed * TUNING.flight.pushRatio; speed += 50) {
      s.glider.speed = speed;
      const { wind } = surroundings(game);
      expect(wind).toBeGreaterThan(last);
      last = wind;
    }
    let wet = 0;
    for (s.glider.x = 0; s.glider.x < TUNING.world.airfieldSpacing; s.glider.x += 200) {
      for (s.time = 0; s.time < 72; s.time += 6) {
        const rain = surroundings(game).rain;
        expect(rain).toBeLessThanOrEqual(1);
        if (rain > 0.5) wet++;
      }
    }
    expect(wet).toBeGreaterThan(5);
    expect(wet).toBeLessThan(300);
    s.weather = 'cumulus';
    expect(surroundings(game).rain).toBe(0);
  });
});

/** Gerade genug Web Audio, um Fehler in Werten und liegen gebliebene Stimmen zu finden. */
function fakeAudio() {
  const stats = { now: 0, state: 'suspended', long: 0, contexts: 0, live: new Set<{ stopAt: number; onended?: () => void }>() };
  const finite = (...values: number[]) => values.forEach((v) => {
    if (!Number.isFinite(v)) throw new TypeError(`ungültiger Wert ${v}`);
  });
  const param = () => {
    let value = 0;
    return {
      get value() { return value; },
      set value(v: number) { finite(v); value = v; },
      setValueAtTime: (v: number, t: number) => finite(v, t),
      setTargetAtTime: (v: number, t: number, tau: number) => {
        finite(v, t, tau);
        if (t < 0 || tau <= 0) throw new RangeError('Zeit');
        value = v;
      },
      cancelScheduledValues: (t: number) => finite(t),
    };
  };
  const node = () => ({
    gain: param(), frequency: param(), Q: param(), delayTime: param(),
    threshold: param(), knee: param(), ratio: param(), attack: param(), release: param(),
    connect: <T>(to: T) => to,
    disconnect: () => {},
  });
  const source = () => {
    const self = Object.assign(node(), {
      stopAt: Infinity,
      setPeriodicWave: () => {},
      start: (t = 0) => { finite(t); stats.live.add(self); },
      stop: (t: number) => { finite(t); self.stopAt = t; },
    });
    return self;
  };
  class FakeContext {
    sampleRate = 8000;
    destination = node();
    constructor() { stats.contexts++; }
    get currentTime() { return stats.now; }
    get state() { return stats.state; }
    resume = async () => { stats.state = 'running'; };
    suspend = async () => { stats.state = 'suspended'; };
    createGain = node;
    createBiquadFilter = node;
    createDelay = node;
    createDynamicsCompressor = node;
    createOscillator = source;
    createBufferSource = source;
    createPeriodicWave = () => ({});
    createBuffer = (_: number, length: number, rate: number) => {
      const data = new Float32Array(length);
      return { duration: length / rate, getChannelData: () => data };
    };
  }
  const advance = (dt: number) => {
    stats.now += dt;
    for (const s of stats.live) {
      if (s.stopAt > stats.now) continue;
      stats.live.delete(s);
      s.onended?.();
    }
  };
  return { FakeContext, stats, advance };
}

describe('Sound', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('läuft über viele Runden, ohne dass sich Stimmen ansammeln', async () => {
    vi.useFakeTimers();
    const { FakeContext, stats, advance } = fakeAudio();
    const page = { hidden: false };
    vi.stubGlobal('AudioContext', FakeContext);
    vi.stubGlobal('document', page);
    const sound = new Sound();
    let game = new Game(1, 'showers');
    sound.attach(game);
    sound.update(game, 1 / 60, true);
    sound.unlock();
    const lasting = stats.live.size;
    const frame = (running = true) => {
      sound.update(game, 1 / 60, running);
      advance(1 / 60);
    };

    let most = 0;
    for (let round = 0; round < 12; round++) {
      game.start();
      for (let i = 0; i < 60 * 60 && game.state.phase !== 'finished'; i++) {
        const { phase, launchAngle } = game.state;
        const action = (phase === 'launch' && launchAngle > 1.5) || (phase === 'flying' && i % 900 === 0) || (phase === 'circling' && i % 70 === 0);
        const controls = { ...NO_CONTROLS, stick: round % 3 === 0 ? -1 : 0, brakes: round % 4 === 1, action, exit: phase === 'circling' && i % 900 === 899 };
        game.step(controls);
        game.step(NO_CONTROLS);
        frame();
        most = Math.max(most, stats.live.size - lasting);
      }
      game = new Game(round + 2, 'showers', LEVELS[LEVEL_IDS[round % 3]].rules);
      sound.attach(game);
    }
    expect(stats.contexts).toBe(1);
    expect(most).toBeGreaterThan(3);
    expect(most).toBeLessThan(45);

    // Pause: nach kurzer Zeit klingt nur noch, was dauerhaft (und stumm) mitläuft.
    for (let i = 0; i < 20; i++) frame(false);
    expect(stats.live.size).toBe(lasting);
    await vi.advanceTimersByTimeAsync(500);
    expect(stats.state).toBe('suspended');
    frame();
    expect(stats.state).toBe('running');

    // Ein verspätetes Bild im verborgenen Tab darf den Ton nicht wieder öffnen.
    page.hidden = true;
    for (let i = 0; i < 20; i++) frame();
    expect(stats.live.size).toBe(lasting);
    expect(sound.toggleMute()).toBe(true);
  });
});
