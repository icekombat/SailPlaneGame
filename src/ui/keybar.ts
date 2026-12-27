/**
 * Tasten wiederfinden: die Leiste unten im Bild (nur am Rechner), am Handy die Knöpfe, die in einer
 * Lektion wirken, und die Übersicht auf der Pause und am Flugplatz.
 */
import './keybar.css';
import type { Level } from '../config/levels';
import type { Game } from '../core/game';
import type { Controls } from '../core/state';
import { load, save } from '../meta/storage';
import type { LessonRun } from '../school/run';
import { KEYS, type Key } from '../school/steps';
import { down, KEY_ACTS, keyName, overview, touch } from './keys';

/** So viele eigene Flüge lang bleibt die Leiste in der Stufe „Flugschüler“. */
const FIRST_FLIGHTS = 5;
const FLIGHTS_KEY = 'sailplane.keyflights';
const BUTTONS: Record<Key, string> = { up: "[data-hold='up']", down: "[data-hold='down']", brakes: "[data-hold='brakes']", action: "[data-press='action']", exit: "[data-press='exit']", dump: '#water-key', side: '#side-key', flap: '#flaps' };

const make = <K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}, ...children: Node[]) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};

const bar = make('div', { id: 'keybar', hidden: true });
bar.setAttribute('aria-hidden', 'true');
document.getElementById('hud')!.append(bar);

const button = (key: Key) => document.querySelector<HTMLElement>(key === 'flap' ? BUTTONS[key] : `#touch ${BUTTONS[key]}`)!;

/** Bis wann eine Taste noch leuchtet. Ein kurzer Druck bleibt so lange sichtbar, dass man ihn bemerkt. */
const until: Partial<Record<Key, number>> = {};

export function pressKeys(c: Controls): void {
  const now = performance.now();
  for (const key of down(c)) until[key] = now + (key === 'action' || key === 'exit' || key === 'dump' ? 450 : 90);
}

let shown = '';
/** `acts`: wo eine Taste in diesem Flug etwas anderes tut */
function fill(keys: readonly Key[], acts: Partial<Record<Key, string>>): void {
  const id = keys.join() + Object.values(acts).join();
  if (id === shown) return;
  shown = id;
  bar.replaceChildren(...keys.map((key) => {
    const item = make('span', {}, make('kbd', { textContent: keyName(key) }), make('small', { textContent: acts[key] ?? KEY_ACTS[key] }));
    item.dataset.key = key;
    return item;
  }));
}

let counted: Game | null = null;
let flights = Number(load(FLIGHTS_KEY)) || 0;

export interface KeybarView {
  game: Game;
  level: Level;
  /** Der Übungsflug, solange er zu sehen ist */
  run: LessonRun | null;
  /** Ein eigener Flug außerhalb der Flugschule */
  flight: boolean;
}

export function updateKeybar({ game, level, run, flight }: KeybarView): void {
  const { phase } = game.state;
  const airborne = phase === 'launch' || phase === 'flying' || phase === 'circling';
  if (flight && airborne && counted !== game) {
    counted = game;
    save(FLIGHTS_KEY, ++flights);
  }

  let keys: readonly Key[] = [];
  if (run) keys = run.lesson.keys;
  else if (flight && counted === game && level === 'easy' && flights <= FIRST_FLIGHTS) keys = KEYS.filter((k) => k !== 'side' && k !== 'flap' && (k !== 'dump' || !!game.plane && !document.getElementById('water-key')!.hidden));

  const visible = !touch && keys.length > 0 && phase !== 'finished';
  if (bar.hidden === visible) {
    bar.hidden = !visible;
    document.body.classList.toggle('keybar', visible);
  }

  const now = performance.now();
  const lit = (key: Key) => (until[key] ?? 0) > now;
  if (visible) {
    fill(keys, game.rules.turns && !game.rules.lanes ? { side: 'andersherum' } : {});
    const wanted = run?.guide?.step?.key;
    for (const item of bar.children as HTMLCollectionOf<HTMLElement>) {
      const key = item.dataset.key as Key;
      item.classList.toggle('on', lit(key));
      item.classList.toggle('wanted', key === wanted);
    }
  }
  if (touch) {
    for (const key of KEYS) {
      const el = button(key);
      // In der Vorführung bleibt der große Knopf, damit man jederzeit selbst übernehmen kann.
      el.classList.toggle('unused', !!run && !run.lesson.keys.includes(key) && !(run.demo && key === 'action'));
      el.classList.toggle('shows', !!run?.demo && lit(key));
    }
  }
}

function keyList(): HTMLElement {
  return make('ul', { className: 'key-list' }, ...overview().map(({ keys, text }) =>
    make('li', {}, make('span', {}, ...keys.map((k) => make('kbd', { textContent: k }))), document.createTextNode(text))));
}

document.getElementById('pause-keys')!.append(keyList());

// Am Flugplatz öffnet ein „?“ dieselbe Übersicht.
const help = make('div', { id: 'keys-help' });
help.popover = 'auto';
const close = make('button', { textContent: 'Schließen', autofocus: true });
close.setAttribute('popovertarget', 'keys-help');
close.setAttribute('popovertargetaction', 'hide');
help.append(make('h2', { textContent: touch ? 'Knöpfe' : 'Tasten' }), keyList(), close);
const open = make('button', { id: 'keys-open', title: 'Welche Taste tut was?' }, make('b', { textContent: '?' }), make('span', { textContent: touch ? 'Knöpfe' : 'Tasten' }));
open.setAttribute('popovertarget', 'keys-help');
open.setAttribute('aria-label', 'Welche Taste tut was?');
document.getElementById('title')!.append(open, help);
// Leertaste, Enter und Escape gehören hier dem Browser, sonst flöge man beim Lesen los.
for (const el of [open, help]) el.addEventListener('keydown', (e) => e.stopPropagation());
