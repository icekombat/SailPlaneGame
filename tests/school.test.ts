import { describe, expect, it } from 'vitest';
import { cloudBase } from '../src/air/day';
import { crestsOnLeg, waveLift, waveTop } from '../src/air/waves';
import { REGION_IDS, REGIONS } from '../src/config/regions';
import { TUNING } from '../src/config/tuning';
import { NO_CONTROLS, type Controls } from '../src/core/state';
import { Game } from '../src/core/game';
import { createInstructor } from '../src/school/instructor';
import { LessonRun } from '../src/school/run';
import { weite } from '../src/school/weite';
import { seite } from '../src/school/seite';
import { klappen } from '../src/school/klappen';
import { legFeature } from '../src/world/ridges';
import { ADVANCED, calm, CHAPTERS, flyRival, isFlight, judgeLesson, LESSONS, lessonGame, LONGEST, startLesson, verdict, type FlightLesson, type Outcome } from '../src/school/lessons';
import { blue } from '../src/school/blue';
import { cloud } from '../src/school/cloud';
import { wave } from '../src/school/wave';
import { rivalGhost } from '../src/meta/rival';
import { sampleGhost } from '../src/meta/ghost';
import { World } from '../src/world/world';

const FLIGHTS = LESSONS.filter(isFlight);

function fly(lesson: FlightLesson, pilot: (game: Game) => () => Controls) {
  const game = lessonGame(lesson);
  startLesson(lesson, game);
  const steer = pilot(game);
  let outcome: Outcome | null = null;
  while (!(outcome = judgeLesson(lesson, game))) game.step(steer());
  return { outcome, seconds: (game.state.time - lesson.time) / (lesson.pace ?? 1), alt: game.state.glider.alt };
}

describe('Flugschule', () => {
  it.each([...FLIGHTS, ...ADVANCED.filter(isFlight)])('$name: der Fluglehrer schafft die Übung in kurzer Zeit', (lesson) => {
    const flight = fly(lesson, (game) => createInstructor(lesson, game));
    expect(flight.outcome).toBe('done');
    expect(flight.seconds).toBeGreaterThan(8);
    expect(flight.seconds).toBeLessThan(0.7 * (lesson.longest ?? LONGEST));
  });

  it.each([weite, seite, klappen])('$name: der Lehrer kreist einmal unter jeder der beiden Wolken', (lesson) => {
    const run = new LessonRun(lesson, true);
    const turns: number[] = [];
    run.game.events.on('circleStart', () => turns.push(run.game.state.glider.x));
    for (let i = 0; i < 120 * 90 && !run.outcome; i++) run.tick(NO_CONTROLS);
    expect(run.outcome).toBe('done');
    expect(turns).toHaveLength(2);
    expect(turns[1] - turns[0]).toBeGreaterThan(2000);
  });

  it('wer nicht einkreist, fliegt am Aufwind vorbei', () => {
    for (const lesson of FLIGHTS.filter((l) => l.style === 'circle' || l.style === 'wave')) expect(fly(lesson, () => () => NO_CONTROLS).outcome, lesson.id).toBe('past');
  });

  it('auch ein später Einstieg in den Bart gelingt', () => {
    for (const lesson of [cloud, blue]) {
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
    for (const lesson of FLIGHTS) {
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

describe('Aufbau der Flugschule', () => {
  it('jede Lektion kommt genau einmal vor und erklärt sich knapp', () => {
    expect(new Set(LESSONS.map((l) => l.id)).size).toBe(LESSONS.length);
    expect(CHAPTERS.flatMap((c) => c.lessons)).toEqual(LESSONS);
    for (const l of LESSONS) {
      expect(l.idea.length, l.id).toBeLessThan(130);
      expect(l.rule.length, l.id).toBeLessThan(90);
      expect(l.goal.length, l.id).toBeLessThan(70);
      expect(l.name.length, l.id).toBeLessThan(26);
      const game = lessonGame(l);
      for (const outcome of ['done', 'past', 'low', 'ground', 'late'] as const) if (outcome !== 'done') expect(verdict(l, outcome, game).length, l.id).toBeGreaterThan(20);
    }
  });

  it('ein Vergleichsflugzeug startet am selben Ort und fliegt immer gleich', () => {
    const lesson: FlightLesson = {
      ...cloud, plane: { id: 'ls4' },
      rival: { id: 'k8', name: 'K 8', pilot: () => () => NO_CONTROLS },
    };
    const game = lessonGame(lesson);
    startLesson(lesson, game);
    expect(game.plane!.id).toBe('ls4');
    const track = rivalGhost(lesson)!;
    expect(track).toEqual(rivalGhost(lesson));
    const pose = sampleGhost(track, 0.01) ?? sampleGhost(track, 0.125)!;
    expect(Math.abs(pose.x - game.state.glider.x)).toBeLessThan(80);
    expect(flyRival(lesson)!.plane!.id).toBe('k8');
    expect(rivalGhost(cloud)).toBeNull();
  });
});

describe('Ruhige Luft', () => {
  it('kein Hang und keine Straße, auch nicht auf den ersten Abschnitten', () => {
    for (const region of Object.values(REGIONS)) {
      for (let leg = 0; leg < 6; leg++) expect(legFeature({ seed: 5, regionAt: () => calm(region) }, leg)).toBe('none');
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
  const lesson = wave;
  const game = lessonGame(lesson);
  startLesson(lesson, game);
  const steer = createInstructor(lesson, game);
  while (!judgeLesson(lesson, game)) game.step(steer());
  expect(game.state.glider.alt).toBeGreaterThan(cloudBase(game.state.hour, REGIONS.alpen) + 150);
});
