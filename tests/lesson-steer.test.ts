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

  it('Kreisen und Klappen sind hier noch gesperrt', () => {
    practise(steer, () => ({ stick: 0, brakes: true, action: true, exit: false }), ({ game }) => {
      expect(game.state.phase).toBe('flying');
      expect(game.state.glider.brakes).toBe(0);
    });
  });
});
