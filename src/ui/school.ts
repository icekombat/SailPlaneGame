import type { Rules } from '../config/rules';
import type { Game } from '../core/game';
import { CHAPTERS, EXTRAS, GROUPS, isFlight, LESSONS, type Lesson, type LessonId, type Outcome, verdict } from '../school/lessons';
import { EXAM, examOffered, needs, newKeys, nextLesson, stateOf, type Learned } from '../school/progress';
import { SCRIPT } from '../school/script';
import type { Key } from '../school/steps';
import { actOf, keyName, withKeys } from './keys';
import { drawLesson, VIEWS } from './lessons';
import { drawRoute, paintRoom, paintView, thistles } from './school-board';
import { showScreen } from './screens';

const el = (id: string) => document.getElementById(id)!;
const set = (id: string, text: string) => (el(id).textContent = text);
const focus = (selector: string) => document.querySelector<HTMLElement>(selector)!.focus({ preventScroll: true });

/** Wohin die Kreide zeigt, wenn man eine gesperrte Station antippt */
let learnedNow: Learned = { done: new Set(), tries: {} };
let hush = 0;

export function showSchool(learned: Learned): void {
  learnedNow = learned;
  const count = LESSONS.filter((l) => learned.done.has(l.id)).length;
  set('school-count', count === LESSONS.length ? 'Alles geschafft. Jetzt bist du bereit für den Tag!' : `${count} von ${LESSONS.length} Lektionen geschafft`);
  const next = nextLesson(learned);
  let n = 0;
  const map = el('lesson-list');
  map.replaceChildren(el('school-chalk'), ...CHAPTERS.map((chapter) => {
    const part = document.createElement('section');
    part.className = 'stage';
    const title = document.createElement('h3');
    const name = document.createElement('span');
    name.textContent = chapter.name;
    title.append(name);
    part.append(title, ...chapter.lessons.map((lesson) => station(lesson, String(++n), learned, next)));
    for (const { lesson, after } of EXTRAS) if (chapter.lessons.includes(after)) part.append(station(lesson, '+', learned, next, true));
    return part;
  }), ...GROUPS.map((group) => advanced(group, learned)));
  el('exam-note').hidden = !examOffered(learned);
  showScreen('school');
  const screen = el('school');
  screen.scrollTop = 0;
  const button = map.querySelector<HTMLElement>(`[data-menu='lesson:${next ?? LESSONS[0].id}']`)!;
  button.focus({ preventScroll: true });
  // Am Handy muss man rollen: Die nächste Lektion soll gleich zu sehen sein.
  if (button.getBoundingClientRect().bottom > screen.clientHeight * 0.85) button.scrollIntoView({ block: 'center' });
  redraw();
}

/** Ein eigenes Feld unter dem Lernweg: Es gehört nicht zum Weg bis zum Ziel und zählt nicht mit. */
function advanced({ name, lessons }: (typeof GROUPS)[number], learned: Learned): HTMLElement {
  const part = document.createElement('section');
  part.className = 'advanced';
  const title = document.createElement('h3');
  const count = lessons.filter((l) => learned.done.has(l.id)).length;
  const note = document.createElement('small');
  note.textContent = `freiwillig · ${count} von ${lessons.length}`;
  title.append(name, note);
  part.append(title, ...lessons.map((lesson) => station(lesson, '+', learned, null, true)));
  return part;
}

function redraw(): void {
  if (el('school').hidden) return;
  paintView(el('school-window') as HTMLCanvasElement);
  drawRoute(el('lesson-list'), el('school-chalk') as HTMLCanvasElement);
}

paintRoom();
el('bouquet').innerHTML = thistles();
// Ändert sich die Größe oder kommt die Schrift erst jetzt, wird neu gemalt.
new ResizeObserver(redraw).observe(el('lesson-list'));
void document.fonts.ready.then(redraw);

el('lesson-list').addEventListener('click', (e) => {
  const item = (e.target as Element).closest<HTMLElement>("button[data-kind='locked']");
  if (!item) return;
  const id = item.dataset.menu!.slice('lesson:'.length) as LessonId;
  const say = `Zuerst: ${SCRIPT[needs(id, learnedNow)!].name}`;
  clearTimeout(hush);
  for (const old of el('lesson-list').querySelectorAll('em')) old.remove();
  const note = document.createElement('em');
  note.textContent = say;
  item.append(note);
  set('school-say', say);
  hush = window.setTimeout(() => note.remove(), 2600);
});

function station(lesson: Lesson, n: string, learned: Learned, next: LessonId | null, extra = false): HTMLButtonElement {
  const state = stateOf(lesson.id, learned);
  const kind = state === 'open' && lesson.id === next ? 'next' : state;
  const item = document.createElement('button');
  item.dataset.menu = `lesson:${lesson.id}`;
  item.dataset.kind = kind;
  item.classList.toggle('extra', extra);
  // Gesperrte bleiben antippbar, damit sie sagen können, was zuerst dran ist.
  if (kind === 'locked') item.setAttribute('aria-disabled', 'true');
  const number = document.createElement('i');
  number.textContent = kind === 'done' ? '' : n;
  const text = document.createElement('span');
  const name = document.createElement('b');
  name.textContent = lesson.name;
  text.append(name);
  const group = GROUPS.find((g) => g.lessons.includes(lesson));
  const note = group ? group.note : extra ? 'Zugabe, freiwillig' : kind === 'next' ? 'Hier geht’s weiter' : kind === 'open' ? 'noch offen' : '';
  if (note) {
    const small = document.createElement('small');
    small.textContent = note;
    text.append(small);
  }
  item.append(number, text);
  const missing = kind === 'locked' ? needs(lesson.id, learned) : null;
  const said = missing ? `gesperrt. Zuerst: ${SCRIPT[missing].name}` : kind === 'done' ? 'geschafft' : note;
  item.setAttribute('aria-label', `${extra ? '' : `Lektion ${n}: `}${lesson.name}${said && `, ${said}`}`);
  if (missing) item.title = `Zuerst: ${SCRIPT[missing].name}`;
  return item;
}

/** Ein Bild der Taste, am Handy sieht es aus wie der Knopf im Flug. */
function keyCard(key: Key, fresh: boolean, rules: Rules | undefined): HTMLElement {
  const item = document.createElement('figure');
  item.className = fresh ? 'fresh' : '';
  const cap = document.createElement('kbd');
  cap.dataset.key = key;
  cap.textContent = keyName(key);
  const acts = document.createElement('figcaption');
  acts.textContent = actOf(key, rules, true);
  item.append(cap, acts);
  if (fresh) {
    const flag = document.createElement('em');
    flag.textContent = 'neu';
    item.append(flag);
  }
  return item;
}

export function showLesson(lesson: Lesson): void {
  const flight = isFlight(lesson);
  set('lesson-title', lesson.name);
  const chapter = CHAPTERS.find((c) => c.lessons.includes(lesson));
  set('lesson-stage', chapter ? `${chapter.name} · Lektion ${LESSONS.indexOf(lesson) + 1} von ${LESSONS.length}` : GROUPS.find((g) => g.lessons.includes(lesson))?.name ?? 'Zugabe');
  drawLesson(el('lesson-art'), lesson.id);
  set('lesson-idea', lesson.idea);
  const fresh = newKeys(lesson.id);
  el('lesson-keys').replaceChildren(...(flight ? lesson.keys : []).map((key) => keyCard(key, fresh.includes(key), isFlight(lesson) ? lesson.rules : undefined)));
  set('lesson-goal', lesson.goal);
  document.querySelector<HTMLElement>("#lesson [data-menu='demo']")!.hidden = !flight;
  showScreen('lesson');
  el('lesson').scrollTop = 0;
  focus("#lesson [data-menu='fly']");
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
  const screen = el('lesson-end');
  screen.classList.toggle('failed', !done && !demo);
  // Der erste Alleinflug wird gefeiert.
  const party = done && !demo && lesson.id === EXAM;
  screen.classList.toggle('party', party);
  el('bouquet').toggleAttribute('hidden', !party);
  set('lesson-end-title', demo ? 'So geht das' : done ? 'Geschafft!' : 'Fast! Versuch es noch einmal');
  set('lesson-end-rule', done && !demo ? lesson.rule : '');
  set('lesson-end-text', demo ? 'Jetzt bist du dran.' : withKeys(verdict(lesson, outcome, game)));
  el('lesson-end-words').replaceChildren(...(done && !demo ? lesson.words : []).map(({ word, means }) => {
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
  screen.scrollTop = 0;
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
