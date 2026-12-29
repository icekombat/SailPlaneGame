import { describe, expect, it } from 'vitest';
import { NO_CONTROLS } from '../src/core/state';
import { aloneSince } from '../src/school/lesson';
import { createStudent, LessonRun } from '../src/school/run';
import { speed } from '../src/school/speed';
import { steer } from '../src/school/steer';
import { allow, type Step } from '../src/school/steps';

const ok = { ...NO_CONTROLS, action: true };
const push = { ...NO_CONTROLS, stick: -1 };
const pull = { ...NO_CONTROLS, stick: 1 };
const lesson = (...steps: Step[]) => ({ ...steer, steps });

describe('Geführte Schritte', () => {
  it('das Spiel steht still, bis „Verstanden“ kommt, und Pfeiltasten zählen nicht dafür', () => {
    const run = new LessonRun(lesson({ say: 'Hallo', wait: 'ok' }));
    const { x } = run.game.state.glider;
    for (let i = 0; i < 50; i++) expect(run.tick({ ...pull, exit: true })).toBe(false);
    expect(run.game.state.glider.x).toBe(x);
    expect(aloneSince(run.game)).toBeNull();
    run.tick(ok);
    expect(run.guide!.finished).toBe(true);
    expect(aloneSince(run.game)).toBe(run.game.state.time);
    expect(run.tick(NO_CONTROLS)).toBe(true);
    // „Verstanden“ lässt niemanden kreisen.
    expect(run.game.state.phase).toBe('flying');
  });

  it('die richtige Taste löst und wirkt gleich, die falsche zählt als ein Fehler', () => {
    const run = new LessonRun(lesson({ say: 'Drück', wait: 'key', key: 'down', until: (_, s) => s > 0.5 }));
    // Wer beim Anhalten noch zieht, hat nichts falsch gemacht.
    for (let i = 0; i < 9; i++) expect(run.tick(pull)).toBe(false);
    expect(run.guide!.mistakes).toBe(0);
    run.tick(NO_CONTROLS);
    for (let i = 0; i < 9; i++) expect(run.tick(pull)).toBe(false);
    expect(run.guide!.mistakes).toBe(1);
    expect(run.tick(push)).toBe(true);
    expect(run.guide!.frozen).toBe(false);
    expect(run.guide!.mistakes).toBe(0);
    for (let i = 0; i < 62; i++) run.tick(push);
    expect(run.guide!.finished).toBe(true);
  });

  it('nach kurzem Tippen in der ersten Lektion wartet der Lehrer und der Flug geht nahtlos weiter', () => {
    const run = new LessonRun(steer);
    const student = createStudent(run);
    for (let i = 0; i < 10 && run.guide!.step?.key !== 'down'; i++) run.tick(student());
    expect(run.tick(push)).toBe(true);
    for (let i = 0; i < 120; i++) run.tick(NO_CONTROLS);
    expect(run.guide!.frozen).toBe(true);
    expect(run.guide!.step?.key).toBe('down');
    expect(run.guide!.mistakes).toBe(1);
    expect(run.game.state.time).toBeLessThan(1);
    const x = run.game.state.glider.x;
    expect(run.tick(NO_CONTROLS)).toBe(false);
    expect(run.game.state.glider.x).toBe(x);
    for (let i = 0; i < 47; i++) expect(run.tick(push)).toBe(false);
    expect(run.tick(push)).toBe(true);
    expect(run.guide!.mistakes).toBe(0);
    for (let i = 0; i < 120 * 60 && !run.outcome; i++) run.tick(student());
    expect(run.outcome).toBe('done');
  });

  it('nach einem Tastenschritt wird der nächste wartende Schritt nicht übersprungen', () => {
    const run = new LessonRun(lesson({ say: 'Drück', wait: 'key', key: 'down' }, { say: 'Gelesen?', wait: 'ok' }));
    expect(run.tick(push)).toBe(true);
    expect(run.guide!.step?.say).toBe('Gelesen?');
    expect(run.tick(NO_CONTROLS)).toBe(false);
    run.tick(ok);
    expect(run.guide!.finished).toBe(true);
  });

  it('eine Frage geht erst mit der richtigen Antwort weiter', () => {
    const run = new LessonRun(lesson({ say: 'Steigst du?', wait: 'answer', options: ['Ja', 'Nein'], right: 1 }));
    expect(run.tick(ok)).toBe(false);
    expect(run.guide!.answer(0)).toBe(false);
    expect(run.guide!.mistakes).toBe(1);
    expect(run.guide!.answer(1)).toBe(true);
    expect(run.tick(NO_CONTROLS)).toBe(true);
    expect(aloneSince(run.game)).not.toBeNull();
  });

  it('ein Schritt wartet auf seine Stelle', () => {
    const run = new LessonRun(lesson({ say: 'Hier', wait: 'ok', when: (g) => g.state.time > 1 }));
    expect(run.guide!.step).toBeNull();
    let flown = 0;
    while (run.tick(NO_CONTROLS)) flown++;
    expect(flown).toBeGreaterThan(110);
    expect(run.guide!.step!.say).toBe('Hier');
  });

  it('nicht gelernte Tasten sind gesperrt', () => {
    expect(allow({ stick: 1, brakes: true, action: true, exit: true, dump: true }, ['down', 'exit'])).toEqual({ stick: 0, brakes: false, action: false, exit: true, dump: false });
  });
});

describe('Zurückspulen', () => {
  it('führt genau an den Anfang des letzten Schritts, beim zweiten Mal einen Schritt davor', () => {
    let run = new LessonRun(steer);
    const student = createStudent(run);
    while (!run.guide!.finished) run.tick(student());
    const { x, alt, speed } = run.game.state.glider;
    for (let i = 0; i < 900; i++) run.tick(push);
    expect(run.canRewind).toBe(true);
    run = run.rewind();
    expect(run.game.state.glider).toMatchObject({ x, alt, speed });
    expect(run.outcome).toBeNull();
    for (let i = 0; i < 300; i++) run.tick(push);
    const earlier = run.rewind();
    expect(earlier.game.state.glider.x).toBeLessThan(x);
    expect(earlier.guide!.finished).toBe(false);
  });

  it('beim Vormachen gibt es keine Ansagen und kein Zurück', () => {
    const run = new LessonRun(steer, true);
    while (!run.outcome) run.tick(NO_CONTROLS);
    expect(run.outcome).toBe('done');
    expect(run.guide).toBeNull();
    expect(run.canRewind).toBe(false);
  });
});

describe('Antippen statt halten', () => {
  const HZ = 120;
  /** Lektion bis zum ersten Schritt, bei dem man halten muss */
  const atHold = (of = steer) => {
    const run = new LessonRun(of);
    const student = createStudent(run);
    for (let i = 0; i < 10 && !run.guide!.step?.keepPressed; i++) run.tick(student());
    return run;
  };
  const tap = (run: LessonRun, seconds: number, on: number, off: number) => {
    const period = Math.round((on + off) * HZ);
    const key = run.guide!.step!.key === 'up' ? pull : push;
    for (let i = 0; i < seconds * HZ; i++) run.tick(i % period < on * HZ ? key : NO_CONTROLS);
  };

  // Auch Pausen unter 0,6 s dürfen das Anhalten nicht aushebeln.
  it.each([[0.1, 0.9], [0.1, 0.5], [0.2, 0.4]])('%f s an und %f s aus kostet auch nach zwei Minuten kaum Höhe', (on, off) => {
    for (const lesson of [steer, speed]) {
      const run = atHold(lesson);
      const { alt } = run.game.state.glider;
      tap(run, 10, on, off);
      // Nur der erste Tipp fliegt, rund eine Sekunde, bis der Lehrer wieder anhält.
      const early = run.game.state.glider.alt;
      expect(alt - early).toBeLessThan(120);
      tap(run, 110, on, off);
      expect(run.outcome).toBeNull();
      // Danach kostet das Antippen gar nichts mehr.
      expect(run.game.state.glider.alt).toBe(early);
      expect(run.game.state.time).toBeLessThan(2);
      expect(run.guide!.frozen).toBe(true);
    }
  });

  it('nach dem zweiten Anhalten geht es erst weiter, wenn man die Taste kurz hält', () => {
    const run = atHold();
    run.tick(push);
    for (let i = 0; i < 2 * HZ; i++) run.tick(NO_CONTROLS);
    for (let i = 0; i < 0.35 * HZ; i++) expect(run.tick(push)).toBe(false);
    expect(run.guide!.charge).toBeGreaterThan(0.8);
    // Loslassen leert die Anzeige wieder.
    run.tick(NO_CONTROLS);
    expect(run.guide!.charge).toBe(0);
    for (let i = 0; i < 0.35 * HZ; i++) expect(run.tick(push)).toBe(false);
    for (let i = 0; i < 0.1 * HZ; i++) run.tick(push);
    expect(run.guide!.frozen).toBe(false);
    expect(run.guide!.insists).toBe(false);
  });

  it('wer gleich hält, wird nie angehalten', () => {
    const run = atHold();
    const first = run.guide!.position.index;
    while (run.guide!.position.index === first) {
      expect(run.tick(push)).toBe(true);
      expect(run.guide!.insists).toBe(false);
    }
  });

  it('mit Uhr zählt die Zeit, nicht die Zahl der Aufrufe', () => {
    const run = atHold();
    let now = 0;
    run.guide!.clock = () => now;
    run.tick(push);
    for (let i = 0; i < 2 * HZ; i++) run.tick(NO_CONTROLS);
    // Im Browser kommt im Stillstand nur ein Aufruf je Bild.
    let frames = 0;
    for (; !run.tick(push); frames++) now += 1 / 60;
    expect(frames / 60).toBeCloseTo(0.4, 1);
  });

  it('Zurückspulen findet nach Antippen und Halten dieselbe Stelle', () => {
    let run = atHold();
    const student = createStudent(run);
    tap(run, 5, 0.1, 0.5);
    while (!run.guide!.finished) run.tick(student());
    const before = { ...run.game.state.glider };
    for (let i = 0; i < 900; i++) run.tick(push);
    run = run.rewind();
    expect(run.game.state.glider).toMatchObject({ x: before.x, alt: before.alt, speed: before.speed });
  });
});
