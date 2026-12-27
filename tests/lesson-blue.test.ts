import { describe, expect, it } from 'vitest';
import { Camera } from '../src/render/camera';
import { segmentOf } from '../src/render/landscape';
import { blue, FIELD, FOREST, LAKE, WARM } from '../src/school/blue';
import { lessonGame, startLesson } from '../src/school/lesson';
import type { Game } from '../src/core/game';
import { NO_CONTROLS, type Controls } from '../src/core/state';
import type { FlightLesson } from '../src/school/lessons';
import { createStudent, LessonRun } from '../src/school/run';
import { checkLesson, idle, practise } from './school-help';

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

describe('Lektion Aufwind ohne Wolken', () => {
  it('ist verständlich, und wer mitmacht, schafft sie schnell', () => {
    checkLesson(blue);
    expect(practise(blue).seconds / blue.pace!).toBeLessThan(60);
  });

  it('See, Wald und gelbes Feld liegen wirklich dort, und nur über dem Feld steigt es', () => {
    const game = lessonGame(blue);
    startLesson(blue, game);
    const { world, air } = game;
    expect([LAKE, FOREST, FIELD].map((x) => world.surfaceAt(x + 100))).toEqual(['water', 'forest', 'field']);
    const field = segmentOf(world, blue.seed, FIELD / 1300);
    expect(field.lake).toBeNull();
    for (const { crop } of field.fields.filter((f) => f.d0 < 100)) expect(['grain', 'stubble', 'plough']).toContain(crop);
    expect(world.surfaceAt(WARM.x)).toBe('field');
    expect(air.liftAt(WARM.x, 500, 5)).toBeGreaterThan(80);
    for (const x of [LAKE + 600, FOREST + 600]) expect(air.liftAt(x, 500, 5)).toBeLessThan(0);
    // Die Vögel kreisen über genau diesem Aufwind, und nur dort.
    expect(air.thermalsBetween(-1e6, 1e6)).toEqual([WARM]);
  });

  it('die Schilder zu See, Wald und Feld stehen auch am Handy im Bild', () => {
    for (const [width, height] of [[1280, 720], [390, 844], [844, 390]]) {
      const run = new LessonRun(blue);
      const cam = new Camera();
      cam.resize(width, height);
      cam.follow(run.game.state.glider.x, 0, run.game.state.glider.alt, 1400, 0);
      const marks = blue.marks!(run.game);
      expect(marks.map((m) => m.kind === 'arrow' && m.text)).toEqual(['See', 'Wald', 'Feld']);
      for (const m of marks) {
        expect(cam.sx(m.x), `${width}`).toBeGreaterThan(15);
        expect(cam.sx(m.x), `${width}`).toBeLessThan(width - 15);
      }
    }
  });

  it('nach der richtigen Antwort zeigt der Pfeil auf die Vögel, und das Spiel wartet', () => {
    const run = new LessonRun(blue);
    expect(run.guide!.answer(0)).toBe(false);
    expect(run.guide!.answer(1)).toBe(false);
    expect(run.guide!.answer(2)).toBe(true);
    run.tick(idle());
    expect(run.guide!.frozen).toBe(true);
    expect(run.guide!.step!.say).toContain('Vögel');
    expect(blue.marks!(run.game)).toMatchObject([{ text: 'Vögel', x: WARM.x }]);
  });

  it('wer nichts tut, fliegt vorbei und bekommt einen neuen Versuch', () => {
    const { run, outcome } = practise(blue, idle);
    expect(outcome).toBe('past');
    const again = run.rewind();
    expect(again.outcome).toBeNull();
    const student = createStudent(again);
    while (!again.outcome) again.tick(student());
    expect(again.outcome).toBe('done');
  });

  it('wer anderthalb Sekunden zu spät einkreist, schafft es trotzdem', () => {
    expect(practise(blue, late(blue, 1.5)).outcome).toBe('done');
    expect(practise(blue, late(blue, 0)).outcome).toBe('done');
  });

  it('wer wahllos drückt, landet in keiner Sackgasse', () => {
    for (let seed = 1; seed <= 8; seed++) expect(practise(blue, masher(blue, seed)).outcome).toBeTruthy();
  });
});
