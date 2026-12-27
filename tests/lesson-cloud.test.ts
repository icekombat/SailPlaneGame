import { describe, expect, it } from 'vitest';
import { cloudsBetween } from '../src/air/clouds';
import { Camera } from '../src/render/camera';
import { cloud, CLOUDS, GOOD } from '../src/school/cloud';
import { lessonGame, startLesson } from '../src/school/lesson';
import type { Game } from '../src/core/game';
import { NO_CONTROLS, type Controls } from '../src/core/state';
import type { FlightLesson } from '../src/school/lessons';
import { createStudent, LessonRun } from '../src/school/run';
import { checkLesson, idle, practise } from './school-help';

const good = CLOUDS[GOOD];

/** Kreist erst `delay` Sekunden nach dem Rat ein, gemessen an der Uhr des Schülers. */
function late(lesson: FlightLesson, delay: number) {
  let since: number | null = null;
  return (game: Game): Controls => {
    const { time, phase } = game.state;
    if (phase !== 'flying') return NO_CONTROLS;
    if (since === null && lesson.coach(game, 'x').includes('einkreisen')) since = time;
    return { ...NO_CONTROLS, action: since !== null && time - since >= delay * (lesson.pace ?? 1) };
  };
}

/** Drückt blind auf Kreisen und Weiter, hält sich beim Kreisen aber irgendwann an den Rat. */
function masher(lesson: FlightLesson, seed: number) {
  let state = seed * 977;
  const random = () => (state = (state * 48271) % 2147483647) / 2147483647;
  return (game: Game): Controls => ({
    ...NO_CONTROLS,
    action: random() < 1 / 60,
    exit: random() < 1 / 900 || (game.state.phase === 'circling' && lesson.coach(game, 'x').includes('{exit}')),
  });
}

describe('Lektion Aufwind unter Wolken', () => {
  it('ist verständlich, und wer mitmacht, schafft sie schnell', () => {
    checkLesson(cloud);
    expect(practise(cloud).seconds / cloud.pace!).toBeLessThan(60);
  });

  it('die pralle Wolke trägt, die zerrupften nicht', () => {
    const game = lessonGame(cloud);
    startLesson(cloud, game);
    CLOUDS.forEach((c, i) => {
      const lift = game.air.liftAt(c.x, 500, 5);
      if (i === GOOD) expect(lift).toBeGreaterThan(80);
      else expect(lift).toBeLessThan(0);
    });
    const looks = cloudsBetween(game.air, cloud.seed, 0, 11, -1e5, 1e5);
    expect(looks.map((l) => l.fray > 0.5)).toEqual(CLOUDS.map((_, i) => i !== GOOD));
  });

  it('beim Fragen sieht man alle drei Wolken, auch am Handy', () => {
    for (const [width, height] of [[1280, 720], [390, 844], [844, 390]]) {
      const run = new LessonRun(cloud);
      const cam = new Camera();
      cam.resize(width, height);
      cam.follow(run.game.state.glider.x, 0, run.game.state.glider.alt, 1100, 0);
      const arrows = cloud.marks!(run.game);
      expect(arrows.map((m) => m.kind === 'arrow' && m.text)).toEqual(['1', '2', '3']);
      for (const c of CLOUDS) {
        expect(cam.sx(c.x), `${width}`).toBeGreaterThan(15);
        expect(cam.sx(c.x), `${width}`).toBeLessThan(width - 15);
      }
    }
  });

  it('nach einer falschen Antwort geht es mit der richtigen weiter', () => {
    const run = new LessonRun(cloud);
    expect(run.guide!.answer(0)).toBe(false);
    expect(run.guide!.mistakes).toBe(1);
    const student = createStudent(run);
    while (!run.outcome) run.tick(student());
    expect(run.outcome).toBe('done');
  });

  it('wer nichts tut, fliegt vorbei und darf es kurz davor noch einmal versuchen', () => {
    const { run, outcome } = practise(cloud, idle);
    expect(outcome).toBe('past');
    expect(run.canRewind).toBe(true);
    const again = run.rewind();
    expect(again.outcome).toBeNull();
    expect(again.game.state.glider.x).toBeLessThan(good.x - 500);
    const student = createStudent(again);
    while (!again.outcome) again.tick(student());
    expect(again.outcome).toBe('done');
  });

  it('wer anderthalb Sekunden zu spät einkreist, schafft es trotzdem', () => {
    expect(practise(cloud, late(cloud, 1.5)).outcome).toBe('done');
    expect(practise(cloud, late(cloud, 0)).outcome).toBe('done');
  });

  it('wer wahllos drückt, landet in keiner Sackgasse', () => {
    for (let seed = 1; seed <= 8; seed++) expect(practise(cloud, masher(cloud, seed)).outcome).toBeTruthy();
  });

  it('wer schon beim ersten Schritt nach der Frage kreist, bekommt guten Rat', () => {
    const run = new LessonRun(cloud);
    run.guide!.answer(GOOD);
    run.tick({ ...idle(), action: true });
    expect(run.game.state.phase).toBe('circling');
    for (let i = 0; i < 600; i++) run.tick(idle());
    expect(run.guide!.finished).toBe(true);
    expect(cloud.coach(run.game, 'x')).toContain('{exit}');
  });
});
