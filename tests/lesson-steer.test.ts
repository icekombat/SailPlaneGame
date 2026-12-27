import { describe, expect, it } from 'vitest';
import { courseOf, RINGS, steer } from '../src/school/steer';
import { checkLesson, idle, practise } from './school-help';

describe('Lektion Steuern', () => {
  it('ist verständlich, und wer mitmacht, schafft sie', () => checkLesson(steer));

  it('wer nichts tut oder nur zieht, verfehlt die Ringe, bekommt aber immer neue', () => {
    for (const alone of [idle, () => ({ ...idle(), stick: 1 })]) {
      const { outcome, run } = practise(steer, alone);
      expect(outcome).toBe('late');
      const { hits, rings } = courseOf(run.game);
      expect(hits).toBeLessThan(RINGS);
      expect(rings.length).toBeGreaterThan(4);
    }
  });

  it('wer die angesagte Taste hält, trifft jeden Ring, auch wenn er spät drückt oder früh loslässt', () => {
    for (const [late, early] of [[0, 0], [0.4, 0], [0, 0.3]]) {
      const { outcome, run } = practise(steer, (game) => {
        const ring = courseOf(game).rings.at(-1);
        if (!ring) return idle();
        const part = (ring.x - game.state.glider.x) / (ring.dir === 1 ? 1100 : 1500);
        return { ...idle(), stick: part < 1 - late && part > early ? ring.dir : 0 };
      });
      expect(outcome).toBe('done');
      expect(courseOf(run.game).rings.map((r) => [r.dir, r.hit])).toEqual([[-1, true], [1, true], [-1, true]]);
    }
  });

  it('Kreisen und Klappen sind hier noch gesperrt', () => {
    practise(steer, () => ({ stick: 0, brakes: true, action: true, exit: false }), ({ game }) => {
      expect(game.state.phase).toBe('flying');
      expect(game.state.glider.brakes).toBe(0);
    });
  });
});
