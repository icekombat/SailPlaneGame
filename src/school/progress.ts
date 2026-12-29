import { isFlight, type LessonId } from './lesson';
import { ADVANCED, EXTRAS, GROUPS, LESSONS } from './lessons';
import type { Key } from './steps';

/** Was jemand in der Flugschule schon hinter sich hat */
export interface Learned {
  done: ReadonlySet<string>;
  /** Fehlversuche je Lektion */
  tries: Readonly<Record<string, number>>;
}

/** Nach so vielen Fehlversuchen geht es trotzdem weiter. Niemand soll steckenbleiben. */
export const ENOUGH = 3;
/** Wer den Alleinflug schafft, kann alles, was davor kommt. */
export const EXAM: LessonId = 'solo';

export type LessonState = 'done' | 'open' | 'locked';

const ORDER = LESSONS.map((l) => l.id);
const isAdvanced = (id: LessonId) => ADVANCED.some((l) => l.id === id);
const passed = (id: string, { done, tries }: Learned) => done.has(id) || (tries[id] ?? 0) >= ENOUGH;

export function stateOf(id: LessonId, learned: Learned): LessonState {
  if (learned.done.has(id)) return 'done';
  const extra = EXTRAS.find((e) => e.lesson.id === id);
  if (extra) return learned.done.has(extra.after.id) ? 'open' : 'locked';
  if (isAdvanced(id)) return learned.done.has(EXAM) ? 'open' : 'locked';
  return ORDER.slice(0, ORDER.indexOf(id)).every((before) => passed(before, learned)) ? 'open' : 'locked';
}

/** Die nächste Lektion auf dem Lernweg, null am Ende */
export const nextLesson = (learned: Learned): LessonId | null => ORDER.find((id) => !passed(id, learned)) ?? ORDER.find((id) => !learned.done.has(id)) ?? null;

/** Innerhalb der freiwilligen Übungen zuerst die nächste offene Übung anbieten. */
export function afterLesson(id: LessonId, learned: Learned, success: boolean): LessonId | null {
  if (isAdvanced(id)) {
    if (!success) return null;
    const own = GROUPS.find((g) => g.lessons.some((l) => l.id === id))!.lessons;
    return [...own, ...ADVANCED].find((l) => stateOf(l.id, learned) === 'open')?.id ?? nextLesson(learned);
  }
  if (success) return nextLesson(learned);
  const index = ORDER.indexOf(id);
  const following = index >= 0 && ORDER[index + 1];
  return following && stateOf(following, learned) === 'open' ? following : null;
}

/** Welche Lektion noch fehlt, bevor diese aufgeht */
export const missingBefore = (id: LessonId, learned: Learned): LessonId | null => ORDER.slice(0, ORDER.indexOf(id)).find((before) => !passed(before, learned)) ?? null;

/** Alles, was mit dieser Lektion als geschafft gilt */
export const covers = (id: LessonId): readonly LessonId[] => (id === EXAM ? ORDER.slice(0, ORDER.indexOf(id) + 1) : [id]);

/** Den Prüfungsflug braucht nur, wer ihn und das meiste davor noch nicht hat. */
export const examOffered = (learned: Learned): boolean => stateOf(EXAM, learned) === 'locked';

/** Was zuerst geschafft sein muss, damit sie aufgeht. Bei einer Zugabe ist es ihre Lektion. */
export const needs = (id: LessonId, learned: Learned): LessonId | null => EXTRAS.find((e) => e.lesson.id === id)?.after.id ?? (isAdvanced(id) ? EXAM : missingBefore(id, learned));

/** Tasten, die in keiner früheren Lektion des Lernwegs vorkamen */
export function newKeys(id: LessonId): readonly Key[] {
  const known = new Set<Key>();
  for (const lesson of [...LESSONS, ...ADVANCED]) {
    if (!isFlight(lesson)) continue;
    if (lesson.id === id) return lesson.keys.filter((key) => !known.has(key));
    for (const key of lesson.keys) known.add(key);
  }
  return [];
}
