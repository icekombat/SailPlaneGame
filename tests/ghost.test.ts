import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TUNING } from '../src/config/tuning';
import { Game } from '../src/core/game';
import { GhostRecorder, loadGhost, sampleGhost, saveGhost, type GhostPose, type GhostTrack } from '../src/meta/ghost';
import { createPilot } from './bot';

const TURN = 2 * Math.PI;
const angle = (a: number, b: number) => Math.abs(a - b - TURN * Math.round((a - b) / TURN));

function fly(seed: number, dt: number = TUNING.step) {
  const game = new Game(seed, 'cumulus');
  // Geprüft wird die Aufzeichnung, nicht der Tag: derselbe Flug wie vor der Umstellung.
  game.air.plain = true;
  const s = game.state;
  const recorder = new GhostRecorder(game);
  const pilot = createPilot(game);
  const poses: Array<GhostPose & { time: number; jump: boolean }> = [];
  // Hier ändern sich Fahrt, Richtung oder Höhe schlagartig, acht Proben pro Sekunde runden das ab.
  let jumped = -1;
  for (const type of ['released', 'circleStart', 'tap', 'circleEnd', 'touchdown'] as const) game.events.on(type, () => (jumped = s.time));
  recorder.record();
  game.start();
  for (let i = 0; i < 600 / dt && s.phase !== 'finished'; i++) {
    game.step(pilot(), dt);
    recorder.record();
    poses.push({ ...s.glider, time: s.time, jump: false });
    if (jumped === s.time) for (const p of poses.slice(-Math.ceil(0.25 / dt))) p.jump = true;
    else if (s.time - jumped < 0.25) poses[poses.length - 1].jump = true;
  }
  return { game, recorder, poses, track: recorder.finish(s.result!.points) };
}

/** Ein kurzer, gültiger Flug für die Speichertests */
const short = (points: number): GhostTrack => ({ points, data: [1, 0, 0, 0, 0, 0, 0, 5, 5, 0, 0, 0] });

class FakeStorage {
  readonly map = new Map<string, string>();
  /** So viele Zeichen passen hinein */
  room = Infinity;
  get length() { return this.map.size; }
  key(i: number) { return [...this.map.keys()][i] ?? null; }
  getItem(k: string) { return this.map.get(k) ?? null; }
  removeItem(k: string) { this.map.delete(k); }
  setItem(k: string, v: string) {
    let used = v.length;
    for (const [key, value] of this.map) if (key !== k) used += value.length;
    if (used > this.room) throw new Error('QuotaExceededError');
    this.map.set(k, String(v));
  }
}

let store: FakeStorage;
beforeEach(() => {
  store = new FakeStorage();
  vi.stubGlobal('localStorage', store);
});
afterEach(() => vi.unstubAllGlobals());

describe('Aufzeichnung', () => {
  const run = fly(7);

  it('gibt den Flug nach dem Umweg über JSON genau wieder', () => {
    const track = JSON.parse(JSON.stringify(run.track)) as GhostTrack;
    expect(track).toEqual(run.track);
    expect(track.data.every(Number.isInteger)).toBe(true);
    let compared = 0;
    for (const p of run.poses) {
      const g = sampleGhost(track, p.time);
      if (!g) continue;
      compared++;
      expect(Math.abs(g.x - p.x)).toBeLessThan(p.jump ? 15 : 1);
      expect(Math.abs(g.alt - p.alt)).toBeLessThan(p.jump ? 30 : 1);
      expect(angle(g.heading, p.heading)).toBeLessThan(p.jump ? 0.6 : 0.15);
      expect(Math.abs(g.pitch - p.pitch)).toBeLessThan(p.jump ? 0.2 : 0.1);
      expect(Math.abs(g.bank - p.bank)).toBeLessThan(p.jump ? 0.2 : 0.1);
    }
    expect(run.poses.filter((p) => p.jump).length).toBeLessThan(run.poses.length / 2);
    // Nur der Rest nach der letzten Probe darf fehlen.
    expect(run.poses.length - compared).toBeLessThanOrEqual(15);
  });

  it('bleibt auch bei langen Flügen klein', () => {
    for (const { track, game } of [run, fly(3), fly(11)]) {
      const perMinute = JSON.stringify(track).length / (game.state.time / 60);
      expect(perMinute * 5).toBeLessThan(50_000);
    }
  });

  it('liefert vor dem Start und nach dem Ende nichts', () => {
    const { track, game } = run;
    expect(sampleGhost(track, -0.01)).toBeNull();
    expect(sampleGhost(track, 0)!.x).toBeCloseTo(TUNING.world.startX);
    expect(sampleGhost(track, game.state.time + 0.2)).toBeNull();
    expect(sampleGhost(track, NaN)).toBeNull();
  });

  it('nimmt nach finish() nichts mehr auf', () => {
    const game = new Game(1);
    const recorder = new GhostRecorder(game);
    game.start();
    const step = () => { game.step({ stick: 0, brakes: false, action: false, exit: false }); recorder.record(); };
    for (let i = 0; i < 240; i++) step();
    const { length } = recorder.finish(5).data;
    for (let i = 0; i < 240; i++) step();
    expect(recorder.finish(5).data.length).toBe(length);
  });

  it('dreht über 2π hinweg den kurzen Weg', () => {
    // 6,2 → 0,1 → 0,3 in Hundertsteln
    const track = { points: 1, data: [1, 0, 0, 0, 620, 0, 0, 0, 0, -610, 0, 0, 0, 0, 20, 0, 0] };
    const middle = sampleGhost(track, 1 / 16)!.heading;
    expect(angle(middle, 6.2 + (0.1 + TURN - 6.2) / 2)).toBeLessThan(1e-9);
    expect(sampleGhost(track, 3 / 16)!.heading).toBeCloseTo(0.2);
  });

  it('bewegt sich gleichmäßig zwischen den Proben', () => {
    const flying = run.poses.filter((p) => p.time > 5 && p.time < 100 && !p.jump);
    for (const p of flying) {
      const [a, b, c] = [-1, 0, 1].map((k) => sampleGhost(run.track, p.time + k / 60)!);
      expect(Math.abs(c.x - 2 * b.x + a.x)).toBeLessThan(1);
    }
  });
});

describe('Speicher', () => {
  it('behält je Strecke nur den besten Flug', () => {
    expect(loadGhost('a')).toBeNull();
    expect(saveGhost('a', short(100))).toBe(true);
    expect(saveGhost('a', short(100))).toBe(false);
    expect(saveGhost('a', short(90))).toBe(false);
    expect(loadGhost('a')).toEqual(short(100));
    expect(saveGhost('a', short(101))).toBe(true);
    expect(loadGhost('a')!.points).toBe(101);
    expect(loadGhost('b')).toBeNull();
  });

  it('wirft die am längsten unbenutzte Strecke hinaus', () => {
    for (let i = 0; i < 12; i++) saveGhost(`r${i}`, short(i));
    loadGhost('r0');
    saveGhost('neu', short(1));
    expect(loadGhost('r1')).toBeNull();
    expect(loadGhost('r0')).not.toBeNull();
    expect(loadGhost('neu')).not.toBeNull();
    expect(store.length).toBe(13);
  });

  it('macht bei vollem Speicher Platz', () => {
    saveGhost('alt', short(1));
    saveGhost('mittel', short(1));
    store.room = [...store.map.values()].join('').length + 10;
    expect(saveGhost('neu', short(1))).toBe(true);
    expect(loadGhost('alt')).toBeNull();
    expect(loadGhost('mittel')).not.toBeNull();
    store.room = 0;
    expect(saveGhost('neu', short(2))).toBe(false);
  });

  it('verkraftet Unsinn im Speicher', () => {
    saveGhost('a', short(5));
    const key = [...store.map.keys()].find((k) => k.endsWith(':a'))!;
    const data = short(1).data;
    const junk: unknown[] = [null, 7, [], {}, { points: 9 }, { points: '9', data }, { points: 9, data: 'x' }, { points: 9, data: [] },
      { points: 9, data: data.slice(0, -1) }, { points: 9, data: [2, ...data.slice(1)] }, { points: 9, data: [...data.slice(0, -1), null] }];
    for (const text of ['', '{kaputt', ...junk.map((j) => JSON.stringify(j))]) {
      store.map.set(key, text);
      expect(loadGhost('a'), text).toBeNull();
      expect(saveGhost('a', short(1)), text).toBe(true);
    }
    for (const index of ['{kaputt', '5', '[1,null]']) {
      store.map.set('sailplane.ghosts2', index);
      expect(loadGhost('a')).toEqual(short(1));
    }
    expect(sampleGhost({ points: 1, data: [] }, 0)).toBeNull();
    expect(saveGhost('leer', { points: 9, data: [] })).toBe(false);
  });

  it('kommt ohne Speicher aus', () => {
    vi.stubGlobal('localStorage', undefined);
    expect(loadGhost('a')).toBeNull();
    expect(saveGhost('a', short(1))).toBe(false);
    const broken = () => { throw new Error('SecurityError'); };
    vi.stubGlobal('localStorage', { getItem: broken, setItem: broken, removeItem: broken, key: broken, length: 1 });
    expect(loadGhost('a')).toBeNull();
    expect(saveGhost('a', short(1))).toBe(false);
  });
});
