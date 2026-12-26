import type { Game } from '../core/game';
import { NO_CONTROLS, type Controls } from '../core/state';
import type { FlightLesson } from './lesson';

/** Der Fluglehrer macht eine Lektion vor. Er sieht und hört nur, was auch der Schüler sieht. */
export function createInstructor(lesson: FlightLesson, game: Game): () => Controls {
  if (lesson.pilot) return lesson.pilot(game);
  const s = game.state;
  let lastLift = 0;
  return () => {
    const g = s.glider;
    const c = { ...NO_CONTROLS };
    if (s.phase === 'flying') {
      const falling = g.lift < lastLift;
      lastLift = g.lift;
      if (lesson.style === 'circle' || lesson.style === 'wave') c.action = g.lift > 60 && falling;
      if (lesson.style === 'slope') {
        // Vorausschauen und das Gelände mit ruhiger Hand nachfliegen.
        const agl = g.alt - Math.max(game.world.heightAt(g.x), game.world.heightAt(g.x + 450));
        c.stick = agl < 150 ? 1 : agl > 280 ? -0.4 : 0;
      }
    } else if (lesson.style === 'circle' && s.phase === 'circling' && s.circle!.time > 2.2) {
      const known = s.circle!.samples.filter((v): v is number => v !== null);
      const top = Math.max(...known);
      const low = Math.min(...known);
      c.action = top - low > 25 && g.reading > top - (top - low) * 0.08;
    }
    return c;
  };
}
