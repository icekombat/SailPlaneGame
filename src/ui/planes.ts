import './planes.css';
import { CLUB, PLANE_IDS, PLANES, waterFor, type Plane, type PlaneChoice } from '../config/planes';
import { TUNING } from '../config/tuning';
import type { Game } from '../core/game';
import { CLUB_PERFORMANCE, GLIDE, SPEED } from '../flight/polar';
import { planeName, planeOf, type Aircraft } from '../meta/hangar';
import { lookOf, outlinePath } from '../render/shape';
import { showScreen, type MenuChoice } from './screens';

const el = (id: string) => document.getElementById(id)!;
const NS = 'http://www.w3.org/2000/svg';
const number = (v: number, digits = 0) => v.toLocaleString('de-DE', { minimumFractionDigits: digits, maximumFractionDigits: digits });

function make<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

/** Umriss von oben. Alle im selben Maßstab, damit man die Größen vergleichen kann. */
function outline(plane: Plane | null, span: number): SVGSVGElement {
  const look = lookOf(plane);
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', `${-span / 2} -4.6 ${span} 10.4`);
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(NS, 'path');
  path.setAttribute('d', outlinePath(look));
  path.setAttribute('fill', look.round ? look.colors.wingBack : '#ffffff');
  svg.append(path);
  return svg;
}

const LARGEST = Math.max(...PLANE_IDS.map((id) => PLANES[id].span)) + 0.6;

interface Facts {
  glide: string;
  glideAt: string;
  sink: string;
  sinkAt: string;
  span: string;
  load: string;
  water: string;
  fastest: string;
}

/** Das Vereinsflugzeug gibt es nicht wirklich, seine Werte sind an den Instrumenten im Spiel abgelesen. */
function clubFacts(): Facts {
  const { bestSpeed, bestGlide } = CLUB_PERFORMANCE;
  // Tiefster Punkt der Näherungsformel für die Polare
  const r = 3 ** -0.25;
  const sink = (bestSpeed * r * (r * r + 1 / (r * r))) / (2 * bestGlide);
  return {
    glide: number(bestGlide / GLIDE), glideAt: `${number(bestSpeed / SPEED)} km/h`,
    sink: number(sink * TUNING.display.climbToMs, 2), sinkAt: `${number((bestSpeed * r) / SPEED)} km/h`,
    span: '–', load: '–', water: '–', fastest: '–',
  };
}

function facts(p: Plane): Facts {
  const [light, heavy] = [p.polar.mass / p.area, (p.polar.mass + waterFor(p)) / p.area].map((v) => number(v));
  return {
    glide: number(p.polar.glide, p.polar.glide % 1 ? 1 : 0), glideAt: `${p.polar.glideSpeed} km/h`,
    sink: number(p.polar.sink, 2), sinkAt: `${p.polar.sinkSpeed} km/h`,
    span: `${number(p.span, 1)} m`, load: `${light === heavy ? light : `${light}–${heavy}`} kg/m²`,
    water: p.tank ? `${waterFor(p)} l` : 'keins', fastest: `${p.vne} km/h`,
  };
}

const LABELS: Array<[keyof Facts, string, (keyof Facts)?]> = [
  ['glide', 'Gleitzahl', 'glideAt'], ['sink', 'Sinken m/s', 'sinkAt'], ['span', 'Spannweite'],
  ['load', 'Flächenbelastung'], ['water', 'Wasser'], ['fastest', 'Höchstens'],
];

function planeItem(choice: PlaneChoice, chosen: boolean): HTMLButtonElement {
  const plane = planeOf(choice);
  const item = make('button', 'plane');
  item.dataset.menu = `plane:${choice}` satisfies MenuChoice;
  item.setAttribute('aria-pressed', String(chosen));
  const head = make('span', 'plane-head');
  const about = plane ? `${plane.klass} · ${plane.year} · ${plane.seats === 2 ? 'zwei Sitze' : 'ein Sitz'}` : 'Erfunden · für Tagesstrecke und Flugschule';
  head.append(make('b', '', planeName(choice)), make('em', '', about), make('small', '', plane?.text ?? 'Darauf ist das Spiel abgestimmt. Fast jedes echte Muster gleitet besser.'));
  const values = plane ? facts(plane) : clubFacts();
  const list = make('span', 'plane-facts');
  for (const [key, label, more] of LABELS) {
    const cell = make('span');
    cell.append(make('i', '', label), make('b', '', values[key]));
    if (more) cell.append(make('i', '', `bei ${values[more]}`));
    list.append(cell);
  }
  item.append(outline(plane, LARGEST), head, list);
  return item;
}

/** Eigene Seite mit allen Mustern, nach Leistung geordnet. */
export function showPlanes(chosen: PlaneChoice): void {
  const choices: PlaneChoice[] = [CLUB, ...PLANE_IDS];
  const list = el('hangar');
  list.replaceChildren(...choices.map((id) => planeItem(id, id === chosen)));
  showScreen('planes');
  const current = list.querySelector<HTMLElement>("[aria-pressed='true']")!;
  list.scrollTop = Math.max(0, current.offsetTop - list.offsetTop - (list.clientHeight - current.offsetHeight) / 2);
  current.focus({ preventScroll: true });
}

/** Kompakte Zeile auf der Seite „Freier Flug“: gewähltes Muster und, wo es das gibt, der Wasserballast. */
export function fillPlaneRow({ plane: choice, wet }: Aircraft): void {
  const plane = planeOf(choice);
  const open = make('button', 'plane-pick');
  open.dataset.menu = 'plane:list' satisfies MenuChoice;
  const name = make('span');
  name.append(make('b', '', planeName(choice)), make('i', '', `Gleitzahl ${(plane ? facts(plane) : clubFacts()).glide}`));
  open.append(outline(plane, lookOf(plane).half * 2 + 0.6), name, make('u', '', 'ändern'));
  const row: HTMLElement[] = [open];
  if (plane && waterFor(plane) > 0) {
    const tanks = make('span', 'tanks');
    tanks.setAttribute('role', 'group');
    tanks.setAttribute('aria-label', 'Wasserballast');
    for (const full of [false, true]) {
      const button = make('button', '', full ? `${waterFor(plane)} l Wasser` : 'Ohne');
      button.dataset.menu = `ballast:${full ? 'full' : 'empty'}` satisfies MenuChoice;
      button.setAttribute('aria-pressed', String(wet === full));
      tanks.append(button);
    }
    row.push(tanks);
  }
  el('plane-list').replaceChildren(...row);
}

/** Wasseranzeige und Ablassknopf im Flug, nur solange Wasser an Bord ist. */
export function updateWater(game: Game): void {
  const { water = 0, dumping = false } = game.state.glider;
  const chip = el('water');
  el('water-key').hidden = chip.hidden = water <= 0;
  if (chip.hidden) return;
  chip.classList.toggle('open', dumping);
  el('water-left').textContent = `${Math.ceil(water)} l`;
  el('water-act').textContent = dumping ? 'schließen' : 'ablassen';
  // Am Handy liegt derselbe Knopf bei den Tasten.
  const key = el('water-key');
  key.classList.toggle('open', dumping);
  key.lastElementChild!.textContent = `${Math.ceil(water)} l`;
}
