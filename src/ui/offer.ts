/** Beim ersten Flug in einer höheren Stufe: Es gibt etwas Neues zu können. Einmal, abweisbar. */
import './offer.css';
import { LEVELS, type Level } from '../config/levels';
import type { Rules } from '../config/rules';
import { load, save } from '../meta/storage';
import { ADVANCED, type Lesson } from '../school/lessons';
import { showScreen } from './screens';

const KEY = 'sailplane.offered';
/** Welche Fähigkeit welche Lektion erklärt */
const TEACHES: ReadonlyArray<readonly [keyof Rules, Lesson['id']]> = [['lanes', 'weg'], ['widths', 'weite'], ['turns', 'seite'], ['flaps', 'klappen']];

const screen = document.createElement('section');
screen.id = 'offer';
screen.className = 'screen';
screen.hidden = true;
screen.innerHTML = `<h2>Neu in dieser Stufe</h2>
<p id="offer-text"></p>
<p id="offer-idea" class="quiet"></p>
<div class="actions"><button id="offer-learn">Kurz üben</button><button id="offer-fly" class="second">Gleich fliegen</button></div>
<p class="quiet">Die Übung findest du später in der Flugschule.</p>`;
document.body.append(screen);

const offered = (): string[] => {
  const list = load(KEY);
  return Array.isArray(list) ? list : [];
};

let actions: { learn: () => void; fly: () => void } | null = null;
screen.querySelector('#offer-learn')!.addEventListener('click', () => actions?.learn());
screen.querySelector('#offer-fly')!.addEventListener('click', () => actions?.fly());

/**
 * Zeigt das Angebot, wenn es in dieser Stufe etwas Neues gibt, das noch niemand geübt hat.
 * True heißt: Der Start wartet auf eine Antwort.
 */
export function offerLesson(level: Level, done: ReadonlySet<string>, learn: (lesson: Lesson) => void, fly: () => void): boolean {
  const seen = offered();
  const found = TEACHES.find(([rule, id]) => LEVELS[level].rules[rule] && !done.has(id) && !seen.includes(id));
  const lesson = found && ADVANCED.find((l) => l.id === found[1]);
  if (!lesson) return false;
  // Gefragt wird nur einmal, auch wer die Seite hier schließt.
  save(KEY, [...seen, lesson.id]);
  screen.querySelector('#offer-text')!.textContent = `${lesson.name}: ${lesson.goal}`;
  screen.querySelector('#offer-idea')!.textContent = lesson.idea;
  actions = { learn: () => learn(lesson), fly };
  showScreen('offer');
  screen.querySelector<HTMLElement>('#offer-learn')!.focus({ preventScroll: true });
  return true;
}
