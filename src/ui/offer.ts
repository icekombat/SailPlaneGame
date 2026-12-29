/** Beim ersten Flug in einer höheren Stufe: Es gibt etwas Neues zu können. Einmal, abweisbar. */
import './offer.css';
import { LEVELS, type Level } from '../config/levels';
import type { Rules } from '../config/rules';
import { load, save } from '../meta/storage';
import { ADVANCED, type Lesson } from '../school/lessons';
import { showScreen } from './screens';

const KEY = 'sailplane.offered';
/** Welche Fähigkeit welche Lektion erklärt */
const TEACHES: ReadonlyArray<readonly [keyof Rules, Lesson['id']]> = [['lanes', 'weg'], ['widths', 'weite'], ['stall', 'langsam'], ['turns', 'seite'], ['flaps', 'klappen']];

const screen = document.createElement('section');
screen.id = 'offer';
screen.className = 'screen';
screen.hidden = true;
screen.innerHTML = `<h2>Neu in dieser Stufe</h2>
<p id="offer-text"></p>
<p id="offer-idea" class="quiet"></p>
<p id="offer-more"></p>
<div class="actions"><button id="offer-learn">Kurz üben</button><button id="offer-fly" class="second">Gleich fliegen</button></div>
<p class="quiet">Alle Übungen findest du auch in der Flugschule.</p>`;
document.body.append(screen);

const offered = (): string[] => {
  const list = load(KEY);
  return Array.isArray(list) ? list : [];
};

let actions: { learn: () => void; fly: () => void } | null = null;
screen.querySelector('#offer-learn')!.addEventListener('click', () => actions?.learn());
screen.querySelector('#offer-fly')!.addEventListener('click', () => actions?.fly());
// Wie bei den Menüknöpfen löst die Tastatur nur den gerade fokussierten Knopf aus.
screen.addEventListener('keydown', (event) => {
  if (event.target instanceof HTMLButtonElement && (event.key === 'Enter' || event.key === ' ')) {
    event.stopPropagation();
    if (event.repeat) event.preventDefault();
  }
});

/**
 * Zeigt das Angebot, wenn es in dieser Stufe etwas Neues gibt, das noch niemand geübt hat: eine Tafel
 * für alles Neue zusammen. `flapped`: Das Flugzeug hat Wölbklappen, sonst wären sie hier kein Thema.
 * True heißt: Der Start wartet auf eine Antwort.
 */
export function offerLesson(level: Level, flapped: boolean, done: ReadonlySet<string>, learn: (lesson: Lesson) => void, fly: () => void): boolean {
  const seen = offered();
  const fresh = TEACHES.filter(([rule, id]) => LEVELS[level].rules[rule] && (rule !== 'flaps' || flapped) && !done.has(id) && !seen.includes(id));
  const [lesson, ...more] = fresh.flatMap(([, id]) => ADVANCED.filter((l) => l.id === id));
  if (!lesson) return false;
  // Gefragt wird nur einmal, auch wer die Seite hier schließt.
  save(KEY, [...seen, ...fresh.map(([, id]) => id)]);
  screen.querySelector('#offer-text')!.textContent = `${lesson.name}: ${lesson.goal}`;
  screen.querySelector('#offer-idea')!.textContent = lesson.idea;
  screen.querySelector('#offer-more')!.textContent = more.length ? `Auch neu: ${more.map((l) => l.name).join(', ')}` : '';
  actions = { learn: () => learn(lesson), fly };
  showScreen('offer');
  screen.querySelector<HTMLElement>('#offer-learn')!.focus({ preventScroll: true });
  return true;
}
