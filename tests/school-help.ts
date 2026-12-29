import { expect } from 'vitest';
import type { Game } from '../src/core/game';
import { NO_CONTROLS, type Controls } from '../src/core/state';
import { ADVANCED, isFlight, LESSONS, type FlightLesson, type Lesson } from '../src/school/lessons';
import { createStudent, LessonRun } from '../src/school/run';
import { JARGON } from '../src/school/script';

const ORDER = [...LESSONS, ...ADVANCED].map((l) => l.id);
/** Höchstens so viele Wörter je Satz, sonst liest es im Flug niemand. */
const WORDS = 14;

const sentences = (text: string, ends = /(?<=[.!?])\s+/) => text.replace(/(\d)\.(\d)/g, '$1$2').split(ends).filter(Boolean);
const wordsIn = (sentence: string) => sentence.split(/\s+/).filter((w) => /[\p{L}\d{]/u.test(w)).length;
const numbersIn = (text: string) => text.match(/\d[\d.,]*/g)?.length ?? 0;

/** Fachwörter, die in dieser Lektion noch keiner kennt. `before`: auch die Wörter der Lektion selbst sind noch neu. */
export function strange(text: string, lesson: Lesson, before = false): string[] {
  const here = ORDER.indexOf(lesson.id) < 0 ? ORDER.length : ORDER.indexOf(lesson.id);
  return JARGON.filter(([pattern, from]) => pattern.test(text) && (from === null || (before ? ORDER.indexOf(from) >= here : ORDER.indexOf(from) > here))).map(([, from]) => from ?? 'nie');
}

/** Prüft, ob jemand ohne Vorwissen diesen Text versteht. */
export function plain(text: string, lesson: Lesson, before = false): void {
  const where = `${lesson.id}: ${text}`;
  expect(strange(text, lesson, before), where).toEqual([]);
  expect(numbersIn(text), where).toBeLessThanOrEqual(1);
  // Nach einem Doppelpunkt holt man beim Lesen Luft.
  for (const s of sentences(text, /(?<=[.!?:])\s+/)) expect(wordsIn(s), where).toBeLessThanOrEqual(WORDS);
}

/** Fliegt eine Lektion mit ihren Schritten. `alone` übernimmt, sobald der Lehrer nichts mehr ansagt, sonst der Musterschüler. */
export function practise(lesson: FlightLesson, alone?: (game: Game) => Controls, watch?: (run: LessonRun) => void) {
  const run = new LessonRun(lesson);
  const student = createStudent(run);
  const heard = new Set<string>();
  const advice = new Set<string>();
  for (let ticks = 0; !run.outcome; ticks++) {
    if (ticks > 120 * 400) throw new Error(`${lesson.id}: Die Übung endet nie, Schritt ${run.guide?.position.index}`);
    if (run.guide?.step) heard.add(run.guide.step.say);
    else advice.add(lesson.coach(run.game, '{action}'));
    const guided = run.guide !== null && !run.guide.finished;
    run.tick(guided || !alone ? student() : alone(run.game));
    watch?.(run);
  }
  return { run, outcome: run.outcome, heard: [...heard], advice: [...advice], seconds: run.game.state.time - lesson.time };
}

export const idle = () => NO_CONTROLS;

/** Was für jede Übung gilt. Jede Lektion ruft das in ihrem eigenen Test auf. */
export function checkLesson(lesson: Lesson): void {
  plain(lesson.idea, lesson, true);
  plain(lesson.goal, lesson, true);
  plain(lesson.rule, lesson);
  for (const { means } of lesson.words) plain(means, lesson);
  for (const text of Object.values(isFlight(lesson) ? lesson.failures ?? {} : {})) plain(text, lesson);
  if (!isFlight(lesson)) return;
  for (const { say, wrong, options, right, wait, key } of lesson.steps ?? []) {
    expect(sentences(say).length, say).toBeLessThanOrEqual(2);
    for (const text of [say, wrong ?? '', ...(options ?? [])]) plain(text, lesson);
    if (wait === 'answer') expect(options?.[right!], say).toBeTruthy();
    if (wait === 'key') expect(lesson.keys, say).toContain(key);
  }
  const flight = practise(lesson);
  expect(flight.outcome, lesson.id).toBe('done');
  expect(flight.heard, lesson.id).toEqual((lesson.steps ?? []).map((s) => s.say));
  for (const text of flight.advice) plain(text, lesson);
}
