import type { Game } from '../core/game';
import { CHAPTERS, EXTRAS, isFlight, LESSONS, type Lesson, type LessonId, type Outcome, verdict } from '../school/lessons';
import { examOffered, missingBefore, nextLesson, stateOf, type Learned } from '../school/progress';
import { SCRIPT } from '../school/script';
import { KEY_ACTS, keyName, withKeys } from './keys';
import { drawLesson, VIEWS } from './lessons';
import { showScreen } from './screens';

const el = (id: string) => document.getElementById(id)!;
const set = (id: string, text: string) => (el(id).textContent = text);
const focus = (selector: string) => document.querySelector<HTMLElement>(selector)!.focus({ preventScroll: true });

export function showSchool(learned: Learned): void {
  const { done } = learned;
  const count = LESSONS.filter((l) => done.has(l.id)).length;
  set('school-count', count === LESSONS.length ? 'Alle Lektionen geschafft. Jetzt bist du bereit für den Tag!' : 'Schritt für Schritt vom ersten Steuern bis zum weiten Flug.');
  let n = 0;
  el('lesson-list').replaceChildren(...CHAPTERS.map((chapter) => {
    const part = document.createElement('section');
    const title = document.createElement('h3');
    title.textContent = chapter.name;
    part.append(title, ...chapter.lessons.map((lesson) => lessonItem(lesson, String(++n), learned)));
    for (const { lesson, after } of EXTRAS) if (chapter.lessons.includes(after) && done.has(after.id)) part.append(lessonItem(lesson, '+', learned));
    return part;
  }));
  el('exam').hidden = !examOffered(learned);
  showScreen('school');
  const button = document.querySelector<HTMLElement>(`#lesson-list [data-menu='lesson:${nextLesson(learned) ?? LESSONS[0].id}']`)!;
  button.focus({ preventScroll: true });
  button.scrollIntoView({ block: 'nearest' });
}

function lessonItem(lesson: Lesson, n: string, learned: Learned): HTMLButtonElement {
  const state = stateOf(lesson.id, learned);
  const item = document.createElement('button');
  item.dataset.menu = `lesson:${lesson.id}`;
  item.className = state;
  item.disabled = state === 'locked';
  const number = document.createElement('i');
  number.textContent = state === 'done' ? '✓' : n;
  const name = document.createElement('b');
  name.textContent = lesson.name;
  item.append(number, name);
  if (state === 'done') item.setAttribute('aria-label', `${lesson.name}, geschafft`);
  if (state === 'locked') item.title = `Zuerst: ${SCRIPT[missingBefore(lesson.id, learned)!].name}`;
  return item;
}

export function showLesson(lesson: Lesson): void {
  const flight = isFlight(lesson);
  set('lesson-title', lesson.name);
  drawLesson(el('lesson-art'), lesson.id);
  set('lesson-idea', lesson.idea);
  el('lesson-keys').replaceChildren(...(flight ? lesson.keys : []).map((key) => {
    const item = document.createElement('span');
    const cap = document.createElement('kbd');
    cap.textContent = keyName(key);
    item.append(cap, ` ${KEY_ACTS[key]}`);
    return item;
  }));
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

export interface LessonEnd {
  outcome: Outcome;
  /** Nächste Lektion, sobald sie offen ist, auch wenn diese hier nicht geklappt hat */
  next: LessonId | null;
  demo: boolean;
  game: Game;
  /** Kann ab dem letzten Schritt weiterüben, statt von vorn anzufangen */
  retry: boolean;
  badges: readonly string[];
}

export function showLessonEnd(lesson: Lesson, { outcome, next, demo, game, retry, badges }: LessonEnd): void {
  const done = outcome === 'done';
  set('lesson-end-title', demo ? 'So geht das' : done ? 'Geschafft!' : 'Fast! Versuch es noch einmal');
  set('lesson-end-rule', done ? lesson.rule : '');
  set('lesson-end-text', demo ? 'Jetzt bist du dran.' : withKeys(verdict(lesson, outcome, game)));
  el('lesson-end-words').replaceChildren(...(done ? lesson.words : []).map(({ word, means }) => {
    const item = document.createElement('div');
    const name = document.createElement('dt');
    name.textContent = word;
    const text = document.createElement('dd');
    text.textContent = means;
    item.append(name, text);
    return item;
  }));
  set('lesson-end-badge', badges.length ? `${badges.length > 1 ? 'Neue Abzeichen' : 'Neues Abzeichen'}: ${badges.join(', ')}` : '');
  el('lesson-end-badge').hidden = !badges.length;
  const forward = el('lesson-next');
  forward.hidden = demo || !next;
  forward.textContent = done ? 'Nächste Lektion' : 'Trotzdem weiter';
  forward.classList.toggle('second', !done);
  const here = document.querySelector<HTMLElement>("#lesson-end [data-menu='retry']")!;
  here.hidden = done || demo || !retry;
  if (next) forward.dataset.menu = `lesson:${next}`;
  const again = document.querySelector<HTMLElement>("#lesson-end [data-menu='fly']")!;
  again.textContent = demo ? 'Selbst fliegen' : here.hidden ? 'Nochmal' : 'Ganz von vorn';
  again.classList.toggle('second', done ? !forward.hidden : !here.hidden);
  showScreen('lesson-end');
  focus(!here.hidden ? "#lesson-end [data-menu='retry']" : done && !forward.hidden ? '#lesson-next' : "#lesson-end [data-menu='fly']");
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
