import { describe, expect, it } from 'vitest';
import type { Air } from '../src/air/air';
import { enterCircle, setWidth, stepCircle } from '../src/circling/circling';
import { LEVELS } from '../src/config/levels';
import { TUNING } from '../src/config/tuning';
import { Game } from '../src/core/game';
import { NO_CONTROLS } from '../src/core/state';

/** Mittleres Steigen mitten in einem Bart dieser Stärke und Breite, je nach Weite des Kreises */
function climb(width: -1 | 0 | 1, strength: number, radius: number): number {
  const game = new Game(5, 'cumulus', LEVELS.pilot.rules);
  const s = game.state;
  Object.assign(s.glider, { x: 0, alt: 600, speed: TUNING.circle.speed });
  enterCircle(s);
  if (width) setWidth(s, width);
  const air = {
    rules: LEVELS.pilot.rules,
    liftAt: (x: number, _alt: number, _t: number, z: number) => strength * Math.exp(-((x ** 2 + (z - TUNING.circle.radius) ** 2) / (2 * radius ** 2))),
  } as unknown as Air;
  let sum = 0;
  for (let i = 0; i < 600; i++) {
    stepCircle(s, air, NO_CONTROLS, 1 / 60);
    if (i >= 120) sum += s.glider.vario;
  }
  return sum / 480;
}

describe('Kreis verstellen', () => {
  it.each([
    ['eng', -1, 180, 110],
    ['normal', 0, 110, 135],
    ['weit', 1, 55, 170],
  ] as const)('%s ist in manchem Bart die beste Weite', (_name, best, strength, radius) => {
    const all = ([-1, 0, 1] as const).map((w) => climb(w, strength, radius));
    expect(all.indexOf(Math.max(...all)) - 1).toBe(best);
  });

  it('wirkt nur, wo die Stufe es erlaubt, und führt dann mit ▲ nicht hinaus', () => {
    for (const [level, stays] of [['easy', false], ['pilot', true], ['pro', true]] as const) {
      const game = new Game(5, 'cumulus', LEVELS[level].rules);
      game.start();
      Object.assign(game.state.glider, { x: 2700, alt: 700, speed: 450 });
      game.state.phase = 'circling';
      enterCircle(game.state);
      game.step({ ...NO_CONTROLS, exit: true, nudge: -1 }, 1 / 60);
      expect(game.state.phase === 'circling').toBe(stays);
      if (!stays) continue;
      expect(game.state.circle!.width).toBe(-1);
      game.step({ ...NO_CONTROLS, exit: true }, 1 / 60);
      expect(game.state.phase).toBe('flying');
    }
  });
});
