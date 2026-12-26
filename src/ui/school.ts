import type { Game } from '../core/game';
import { CHAPTERS, isFlight, LESSONS, type Lesson, type LessonId, type Outcome, verdict } from '../school/lessons';
import { drawLesson, VIEWS } from './lessons';
import { showScreen } from './screens';

const el = (id: string) => document.getElementById(id)!;
const set = (id: string, text: string) => (el(id).textContent = text);
const focus = (selector: string) => document.querySelector<HTMLElement>(selector)!.focus({ preventScroll: true });
const LIFT_LABELS = ['Was da steigt', 'Woran du es erkennst', 'So fliegst du'] as const;

export function showSchool(done: ReadonlySet<string>): void {
  const count = LESSONS.filter((l) => done.has(l.id)).length;
  set('school-count', count === LESSONS.length ? 'Alle Lektionen geschafft. Jetzt bist du bereit für den Tag!' : 'So kommt man ohne Motor weit: kurz erklärt und gleich ausprobiert.');
  let n = 0;
  el('lesson-list').replaceChildren(...CHAPTERS.map((chapter) => {
    const part = document.createElement('section');
    const title = document.createElement('h3');
    title.textContent = chapter.name;
    part.append(title, ...chapter.lessons.map((lesson) => lessonItem(lesson, ++n, done.has(lesson.id))));
    return part;
  }));
  showScreen('school');
  const next = LESSONS.find((l) => !done.has(l.id)) ?? LESSONS[0];
  const button = document.querySelector<HTMLElement>(`#lesson-list [data-menu='lesson:${next.id}']`)!;
  button.focus({ preventScroll: true });
  button.scrollIntoView({ block: 'nearest' });
}

function lessonItem(lesson: Lesson, n: number, done: boolean): HTMLButtonElement {
  const item = document.createElement('button');
  item.dataset.menu = `lesson:${lesson.id}`;
  item.className = done ? 'done' : '';
  const number = document.createElement('i');
  number.textContent = done ? '✓' : String(n);
  const name = document.createElement('b');
  name.textContent = lesson.name;
  item.append(number, name);
  if (done) item.setAttribute('aria-label', `${lesson.name}, geschafft`);
  return item;
}

export function showLesson(lesson: Lesson): void {
  const flight = isFlight(lesson);
  set('lesson-title', lesson.name);
  drawLesson(el('lesson-art'), lesson.id);
  (lesson.labels ?? LIFT_LABELS).forEach((label, i) => set(`lesson-label-${i + 1}`, label));
  set('lesson-why', lesson.why);
  set('lesson-look', lesson.look);
  set('lesson-fly', lesson.fly);
  set('lesson-goal', lesson.goal);
  const start = document.querySelector<HTMLElement>("#lesson [data-menu='fly']")!;
  start.textContent = flight ? 'Selbst fliegen' : 'Ausprobieren';
  document.querySelector<HTMLElement>("#lesson [data-menu='demo']")!.hidden = !flight;
  showScreen('lesson');
  el('lesson').scrollTop = 0;
  start.focus({ preventScroll: true });
}

/** Werkstatt statt Übungsflug. Fertig ist sie erst auf Knopfdruck, damit man weiterprobieren kann. */
export function showWorkshop(lesson: Lesson): void {
  set('workshop-title', lesson.name);
  set('workshop-goal', lesson.goal);
  const body = el('workshop-body');
  const finished = el('workshop-done') as HTMLButtonElement;
  finished.disabled = true;
  body.replaceChildren();
  VIEWS[lesson.id].workshop!(body, () => {
    finished.disabled = false;
  });
  showScreen('workshop');
  el('workshop').scrollTop = 0;
  body.querySelector<HTMLElement>('input, button')?.focus({ preventScroll: true });
}

export function showLessonEnd(lesson: Lesson, outcome: Outcome, next: LessonId | null, demo: boolean, game: Game, badge?: string): void {
  const done = outcome === 'done';
  set('lesson-end-title', demo ? 'So geht das' : done ? 'Geschafft!' : 'Fast! Versuch es noch einmal');
  set('lesson-end-text', demo ? 'Jetzt bist du dran.' : verdict(lesson, outcome, game));
  set('lesson-end-badge', badge ? `Neues Abzeichen: ${badge}` : '');
  el('lesson-end-badge').hidden = !badge;
  const forward = el('lesson-next');
  forward.hidden = demo || !done || !next;
  if (next) forward.dataset.menu = `lesson:${next}`;
  const again = document.querySelector<HTMLElement>("#lesson-end [data-menu='fly']")!;
  again.textContent = demo ? 'Selbst fliegen' : 'Nochmal';
  again.classList.toggle('second', !forward.hidden);
  showScreen('lesson-end');
  focus(forward.hidden ? "#lesson-end [data-menu='fly']" : '#lesson-next');
}

let live: ((game: Game) => void) | null = null;

/** Ziel, Fortschritt und eigene Anzeige der laufenden Übung */
export function updateGoal(lesson: Lesson, game: Game): void {
  if (!isFlight(lesson)) return;
  el('goal-bar').style.width = `${lesson.progress(game) * 100}%`;
  live?.(game);
}

export function showGoal(lesson: Lesson | null, text = ''): void {
  document.body.classList.toggle('lesson', lesson !== null);
  document.body.classList.toggle('with-field', lesson !== null && isFlight(lesson) && lesson.field === true);
  set('goal-text', text);
  const root = el('lesson-live');
  root.replaceChildren();
  const build = lesson && VIEWS[lesson.id].live;
  root.hidden = !build;
  live = build ? build(root) : null;
}
