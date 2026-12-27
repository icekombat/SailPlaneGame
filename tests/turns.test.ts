import { describe, expect, it } from 'vitest';
import { enterCircle, reverseCircle, stepCircle } from '../src/circling/circling';
import { LEVELS } from '../src/config/levels';
import { CALM } from '../src/config/rules';
import { TUNING } from '../src/config/tuning';
import { Game } from '../src/core/game';
import { NO_CONTROLS } from '../src/core/state';

const R = TUNING.circle.radius;

/** Mittleres Steigen nach einer Kreisdauer, wenn man mitten über dem ersten Bart eindreht */
function circle(seed: number, turns: boolean, reverse: boolean, find: (z: number) => boolean) {
  const game = new Game(seed, 'cumulus', { ...CALM, turns });
  const s = game.state;
  const t = game.air.thermalsBetween(2000, 40000).find((t) => ![1, 2, 5].includes(t.id) && find(t.z))!;
  s.time = (((0.3 - t.offset) % 1) + 1) * t.period;
  Object.assign(s.glider, { x: game.air.core(t, s.time, 600).x, alt: game.world.heightAt(t.x) + 600, speed: TUNING.circle.speed });
  enterCircle(s);
  if (reverse) reverseCircle(s);
  let sum = 0;
  for (let i = 0; i < 600; i++) {
    s.time += 1 / 60;
    stepCircle(s, game.air, NO_CONTROLS, 1 / 60);
    if (i >= 200) sum += s.glider.lift;
  }
  return { mean: sum / 400, z: t.z, game };
}

describe('Drehrichtung', () => {
  it('passt bei Kernen hinter der Flugbahn linksherum, bei Kernen weit davor rechtsherum', () => {
    for (const seed of [3, 5, 9, 11]) {
      const behind = (z: number) => z > R;
      const before = (z: number) => z < -0.2 * R;
      expect(circle(seed, true, false, behind).mean, `${seed}`).toBeGreaterThan(circle(seed, true, true, behind).mean + 20);
      expect(circle(seed, true, true, before).mean, `${seed}`).toBeGreaterThan(circle(seed, true, false, before).mean + 10);
    }
  });

  it('rückt nur die Kerne davor, und die Einstiegsbärte gar nicht', () => {
    const air = new Game(5, 'cumulus', { ...CALM, turns: true }).air;
    const calm = new Game(5, 'cumulus', CALM).air;
    for (const t of calm.thermalsBetween(2000, 30000)) {
      const [a, b] = [air.core(t, 50, 600), calm.core(t, 50, 600)];
      expect(a.x).toBe(b.x);
      const moved = t.z < R && ![1, 2, 5].includes(t.id);
      expect(a.z).toBeCloseTo(moved ? b.z - TUNING.circle.across * R : b.z);
    }
  });

  it('wirkt nur in „Nach Gehör“, und Umdrehen springt nicht', () => {
    for (const [level, turns] of [['pilot', false], ['pro', true]] as const) {
      const game = new Game(5, 'cumulus', LEVELS[level].rules);
      game.start();
      Object.assign(game.state.glider, { x: 2700, alt: 700, speed: 450 });
      game.state.phase = 'circling';
      enterCircle(game.state);
      for (let i = 0; i < 60; i++) game.step({ ...NO_CONTROLS }, 1 / 60);
      const before = { x: game.state.glider.x, cz: game.state.circle!.cz };
      game.step({ ...NO_CONTROLS, side: true }, 1 / 60);
      expect(game.state.circle!.side === -1).toBe(turns);
      expect(Math.abs(game.state.glider.x - before.x)).toBeLessThan(8);
      expect(Math.abs(game.state.circle!.cz - before.cz)).toBeLessThan(25);
    }
  });
});
