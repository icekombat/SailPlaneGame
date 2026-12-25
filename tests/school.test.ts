import { describe, expect, it } from 'vitest';
import { cloudBase } from '../src/air/day';
import { crestsOnLeg, waveLift, waveTop } from '../src/air/waves';
import { REGION_IDS, REGIONS } from '../src/config/regions';
import { TUNING } from '../src/config/tuning';
import { NO_CONTROLS, type Controls } from '../src/core/state';
import { Game } from '../src/core/game';
import { createInstructor } from '../src/school/instructor';
import { judgeLesson, LESSONS, lessonGame, startLesson, type Lesson, type Outcome } from '../src/school/lessons';
import { World } from '../src/world/world';

function fly(lesson: Lesson, pilot: (game: Game) => () => Controls) {
  const game = lessonGame(lesson);
  startLesson(lesson, game);
  const steer = pilot(game);
  let outcome: Outcome | null = null;
  while (!(outcome = judgeLesson(lesson, game))) game.step(steer());
  return { outcome, seconds: game.state.time - lesson.time, alt: game.state.glider.alt };
}

describe('Flugschule', () => {
  it.each(LESSONS)('$name: der Fluglehrer schafft die Übung in kurzer Zeit', (lesson) => {
    const flight = fly(lesson, (game) => createInstructor(lesson, game));
    expect(flight.outcome).toBe('done');
    expect(flight.seconds).toBeGreaterThan(8);
    expect(flight.seconds).toBeLessThan(50);
  });

  it('wer nicht einkreist, fliegt am Aufwind vorbei', () => {
    for (const lesson of LESSONS.filter((l) => l.style === 'circle' || l.style === 'wave')) expect(fly(lesson, () => () => NO_CONTROLS).outcome, lesson.id).toBe('past');
  });

  it('auch ein später Einstieg in den Bart gelingt', () => {
    for (const lesson of LESSONS.slice(0, 2)) {
      let since = 0;
      const outcome = fly(lesson, (game) => {
        const teacher = createInstructor(lesson, game);
        return () => {
          const c = teacher();
          if (game.state.phase === 'flying' && (since > 0 || c.action)) since += TUNING.step;
          return game.state.phase === 'flying' ? { ...c, action: since > 0.35 } : c;
        };
      }).outcome;
      expect(outcome, lesson.id).toBe('done');
    }
  });

  it('jede Übung gibt in jedem Augenblick einen Rat', () => {
    for (const lesson of LESSONS) {
      const game = lessonGame(lesson);
      startLesson(lesson, game);
      const steer = createInstructor(lesson, game);
      while (!judgeLesson(lesson, game)) {
        game.step(steer());
        expect(lesson.coach(game, 'Leertaste').length, lesson.id).toBeGreaterThan(10);
      }
    }
  });
});

describe('Leewelle', () => {
  it('trägt ruhig bis über die Wolken und ist am Boden nicht zu spüren', () => {
    const world = new World(4, REGIONS.alpen);
    const { x } = crestsOnLeg(world, 0)[0];
    const base = cloudBase(13, REGIONS.alpen);
    const ground = world.heightAt(x);
    const at = (alt: number, dx = 0) => waveLift(world, x + dx, alt, alt - ground, base);
    expect(at(base + 300)).toBeGreaterThan(100);
    expect(at(base, TUNING.wave.length / 2)).toBeLessThan(-20);
    expect(at(ground + 200)).toBe(0);
    expect(at(waveTop(base) + 1)).toBe(0);
  });

  it('gibt es nur im Hochgebirge und nur bei starkem Wind', () => {
    for (const id of REGION_IDS) expect(crestsOnLeg(new World(4, REGIONS[id]), 0).length > 0, id).toBe(id === 'alpen');
    const { x } = crestsOnLeg(new World(4, REGIONS.alpen), 0)[0];
    const lift = (weather: 'windy' | 'cumulus') => new Game(4, weather, undefined, REGIONS.alpen).air.liftAt(x, 2300, 52);
    expect(lift('windy')).toBeGreaterThan(80);
    expect(lift('cumulus')).toBeLessThan(10);
  });
});

it('das Ziel der Wellenübung liegt über den Wolken', () => {
  const lesson = LESSONS.find((l) => l.id === 'wave')!;
  const game = lessonGame(lesson);
  startLesson(lesson, game);
  const steer = createInstructor(lesson, game);
  while (!judgeLesson(lesson, game)) game.step(steer());
  expect(game.state.glider.alt).toBeGreaterThan(cloudBase(game.state.hour, REGIONS.alpen) + 150);
});
