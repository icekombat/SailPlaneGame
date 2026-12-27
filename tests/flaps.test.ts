import { describe, expect, it } from 'vitest';
import { PLANES, type PlaneId } from '../src/config/planes';
import { LEVELS } from '../src/config/levels';
import { Game } from '../src/core/game';
import { NO_CONTROLS, type Glider } from '../src/core/state';
import { flapDrag, nextFlap, wantedFlap } from '../src/flight/flaps';
import { polarOf } from '../src/flight/polar';

const glider = (speed: number, flap: -1 | 0 | 1) => ({ plane: polarOf(PLANES.asw27), speed, flap }) as Glider;

describe('Wölbklappen', () => {
  it('haben nur die Muster, die sie in echt haben', () => {
    const with_ = (Object.keys(PLANES) as PlaneId[]).filter((id) => PLANES[id].flaps);
    expect(with_.sort()).toEqual(['asg29', 'ash25', 'asw20', 'asw22', 'asw27', 'eta']);
  });

  it('gehen reihum und machen höchstens 8 % Unterschied', () => {
    const g = glider(polarOf(PLANES.asw27).bestSpeed, 0);
    expect([nextFlap(g), nextFlap(g), nextFlap(g)]).toEqual([1, -1, 0]);
    const best = g.plane!.bestSpeed;
    for (const speed of [best * 0.8, best, best * 1.6]) {
      const all = ([-1, 0, 1] as const).map((flap) => flapDrag(glider(speed, flap), false));
      expect(Math.min(...all)).toBeCloseTo(0.96);
      expect(Math.max(...all)).toBeLessThanOrEqual(1.04 + 1e-9);
      expect(flapDrag(glider(speed, wantedFlap(glider(speed, 0), false)), false)).toBeCloseTo(0.96);
    }
    expect(wantedFlap(glider(best * 1.6, 0), true)).toBe(1);
  });

  it('gelten nur in „Nach Gehör“ und nur für solche Muster', () => {
    for (const [level, plane, counts] of [['pro', 'asw27', true], ['pilot', 'asw27', false], ['pro', 'ls4', false]] as const) {
      const game = new Game(5, 'cumulus', LEVELS[level].rules, undefined, PLANES[plane]);
      game.startInAir(3000, 700, 20);
      game.step({ ...NO_CONTROLS, flap: true }, 1 / 60);
      expect(game.state.glider.flap === 1, `${level} ${plane}`).toBe(counts);
      expect(game.state.glider.flapDrag !== undefined).toBe(counts);
    }
  });
});
