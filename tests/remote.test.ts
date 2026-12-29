import { describe, expect, it } from 'vitest';
import { LEVELS } from '../src/config/levels';
import { REGIONS } from '../src/config/regions';
import { TUNING } from '../src/config/tuning';
import { Game } from '../src/core/game';
import { readMessage } from '../src/net/protocol';
import { DELAY, poseOf, POSES_PER_SECOND, Remote } from '../src/net/remote';
import { createPilot, SKILLED } from '../src/race/pilot';
import { kmOf, landed, Race } from '../src/race/race';
import { idle } from './school-help';

const create = () => new Game(12, 'cumulus', LEVELS.pro.rules, REGIONS.heide, null);

/** Lässt einen Testpiloten fliegen und spielt seine Meldungen einem Mitspieler vor. `lost`: Zeiten ohne Verbindung */
function watchFlight(seconds: number, lost: [number, number] = [0, 0], each: (real: Array<{ x: number; alt: number; phase: string }>, remote: Remote, time: number) => void = () => {}) {
  const flown = create();
  const pilot = createPilot(flown, { ...SKILLED, chooses: true });
  const remote = new Remote(create());
  remote.game.start();
  flown.start();
  const past: Array<{ x: number; alt: number; phase: string }> = [];
  let sent = -1;
  for (let i = 0; i < seconds / TUNING.step && flown.state.phase !== 'finished'; i++) {
    flown.step(pilot());
    const time = i * TUNING.step;
    past.push({ x: flown.state.glider.x, alt: flown.state.glider.alt, phase: flown.state.phase });
    if (Math.floor(time * POSES_PER_SECOND) !== sent) {
      sent = Math.floor(time * POSES_PER_SECOND);
      // Genau so geht es über die Leitung.
      const message = readMessage(JSON.stringify({ t: 'pose', round: 1, pose: poseOf(flown) }));
      if (message?.t !== 'pose') throw new Error('Der Server würde diese Lage ablehnen');
      if (time < lost[0] || time > lost[1]) remote.receive(message.pose);
    }
    remote.advance(time);
    each(past, remote, time);
  }
  return { flown, remote };
}

describe('Mitspieler', () => {
  it('fliegt dort, wo er kurz zuvor wirklich war, auch beim Kreisen', () => {
    let worst = 0;
    let sum = 0;
    let count = 0;
    let circled = 0;
    watchFlight(90, undefined, (past, { game }, time) => {
      if (time < 2) return;
      const real = past[past.length - 1 - Math.round(DELAY / TUNING.step)];
      const g = game.state.glider;
      const off = Math.hypot(g.x - real.x, g.alt - real.alt);
      worst = Math.max(worst, off);
      sum += off;
      count++;
      if (game.state.circle) circled++;
    });
    // Am größten ist es für einen Augenblick beim Eindrehen. 40 m sind eine Zehntelsekunde Flug.
    expect(worst).toBeLessThan(40);
    expect(sum / count).toBeLessThan(5);
    expect(circled).toBeGreaterThan(500);
  });

  it('verblasst in einer Verbindungslücke und ist danach wieder da', () => {
    const seen = new Map<number, number>();
    watchFlight(40, [15, 25], (_, remote, time) => seen.set(Math.round(time), remote.presence));
    expect(seen.get(14)).toBe(1);
    expect(seen.get(24)).toBe(0);
    expect(seen.get(30)).toBe(1);
  });

  it('nimmt keine unpassenden Lagen an', () => {
    const remote = new Remote(create());
    remote.game.start();
    for (const pose of [[1, 2, 3], Array(14).fill(1e9), [5, 99, ...Array(12).fill(0)], [-1, 2, ...Array(12).fill(0)]]) remote.receive(pose);
    remote.advance(10);
    expect(remote.game.state.glider.x).toBe(create().state.glider.x);
  });

  it('gewertet wird, was der Server meldet. Wer ausscheidet, hält das Rennen nicht auf.', () => {
    const [a, b] = [new Remote(create()), new Remote(create())];
    const racer = (name: string, remote: Remote) => ({ name, style: '', color: [0, 0, 0] as const, game: remote.game, advance: (time: number) => remote.advance(time) });
    const race = new Race([{ name: 'Du', style: '', color: [0, 0, 0], game: create(), advance: null }, racer('Ada', a), racer('Bo', b)], true);
    race.start();
    while (!landed(race.racers[0])) race.step(idle());
    expect(race.airborne).toHaveLength(2);
    race.finish();
    // Echte Mitspieler lassen sich nicht vorspulen.
    expect(race.airborne).toHaveLength(2);
    a.settle({ kind: 'airfield', surface: 'airfield', soft: true, km: 41.5, points: 9000 });
    b.settle(null);
    expect(race.over).toBe(true);
    expect(race.standing.map((r) => r.name)).toEqual(['Ada', 'Du', 'Bo']);
    expect(kmOf(race.racers[1])).toBe(41.5);
  });
});
