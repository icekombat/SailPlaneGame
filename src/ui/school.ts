import type { Game } from '../core/game';
import { FAILURES, LESSONS, type Lesson, type LessonId, type Outcome } from '../school/lessons';
import { drawLesson } from './school-art';
import { showScreen } from './screens';

const el = (id: string) => document.getElementById(id)!;
const set = (id: string, text: string) => (el(id).textContent = text);
const focus = (selector: string) => document.querySelector<HTMLElement>(selector)!.focus({ preventScroll: true });

export function showSchool(done: ReadonlySet<string>): void {
  const count = LESSONS.filter((l) => done.has(l.id)).length;
  set('school-count', count === LESSONS.length ? 'Alle Lektionen geschafft, dein Flugschein ist verdient!' : 'Ohne Motor bleibt nur oben, wer Aufwind findet. Hier lernst du alle Arten kennen.');
  el('lesson-list').replaceChildren(...LESSONS.map((lesson, n) => {
    const item = document.createElement('button');
    item.dataset.menu = `lesson:${lesson.id}`;
    item.className = done.has(lesson.id) ? 'done' : '';
    const number = document.createElement('i');
    number.textContent = done.has(lesson.id) ? '✓' : String(n + 1);
    const name = document.createElement('b');
    name.textContent = lesson.name;
    item.append(number, name);
    if (done.has(lesson.id)) item.setAttribute('aria-label', `${lesson.name}, geschafft`);
    return item;
  }));
  showScreen('school');
  const next = LESSONS.find((l) => !done.has(l.id)) ?? LESSONS[0];
  focus(`#lesson-list [data-menu='lesson:${next.id}']`);
}

export function showLesson(lesson: Lesson): void {
  set('lesson-title', lesson.name);
  drawLesson(el('lesson-art'), lesson.id);
  set('lesson-why', lesson.why);
  set('lesson-look', lesson.look);
  set('lesson-fly', lesson.fly);
  set('lesson-goal', lesson.goal);
  showScreen('lesson');
  el('lesson').scrollTop = 0;
  focus("#lesson [data-menu='fly']");
}

export function showLessonEnd(lesson: Lesson, outcome: Outcome, next: LessonId | null, demo: boolean): void {
  const done = outcome === 'done';
  set('lesson-end-title', demo ? 'So geht das' : done ? 'Geschafft!' : 'Fast! Versuch es noch einmal');
  set('lesson-end-text', demo ? 'Jetzt bist du dran.' : done ? lesson.success : FAILURES[outcome]);
  const forward = el('lesson-next');
  forward.hidden = demo || !done || !next;
  if (next) forward.dataset.menu = `lesson:${next}`;
  const again = document.querySelector<HTMLElement>("#lesson-end [data-menu='fly']")!;
  again.textContent = demo ? 'Selbst fliegen' : 'Nochmal';
  again.classList.toggle('second', !forward.hidden);
  showScreen('lesson-end');
  focus(forward.hidden ? "#lesson-end [data-menu='fly']" : '#lesson-next');
}

/** Ziel und Fortschritt der laufenden Übung */
export function updateGoal(lesson: Lesson, game: Game): void {
  el('goal-bar').style.width = `${lesson.progress(game) * 100}%`;
}

export function showGoal(lesson: Lesson | null, text = ''): void {
  document.body.classList.toggle('lesson', lesson !== null);
  set('goal-text', text);
}
