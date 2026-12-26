import type { Game } from '../../core/game';
import { DRY, height, kmh, NEAR, rivalHeightAt, rivalNow, WET } from '../../school/ballast';
import { km } from '../format';
import { cloud, label, LAND, path, plane, spiral, up } from './art';
import './ballast.css';
import type { LessonView } from './view';

const tens = (v: number) => `${Math.round(v / 10) * 10} m`;

/** Vorsprung als Strecke, bis beide im Bart sind, danach als Höhe */
function leadText(ahead: number, higher: number, together: boolean): string {
  if (!together) return `${km(Math.abs(ahead) / 1000)} km ${ahead < 0 ? 'zurück' : 'Vorsprung'}`;
  return Math.abs(higher) < 5 ? 'Gleich hoch' : `${tens(Math.abs(higher))} ${higher < 0 ? 'tiefer' : 'höher'}`;
}

/** Du gegen „ohne Wasser“ */
function live(root: HTMLElement): (game: Game) => void {
  const table = document.createElement('div');
  table.className = 'duel';
  const cells = ['', 'Du', 'Leer', 'Wasser', '', '0 l', 'Fahrt km/h', '', '', 'Höhe', '', ''].map((text) => {
    const cell = document.createElement('span');
    cell.textContent = text;
    return cell;
  });
  table.append(...cells);
  const lead = document.createElement('div');
  root.append(table, lead);
  return (game) => {
    // Hinter der Erklärseite steht das Flugzeug noch am Platz.
    if (game.state.phase === 'ready') return;
    const { water = 0, dumping, speed, x } = game.state.glider;
    const other = rivalNow(game);
    const gliding = x < NEAR;
    // Auf der Gleitstrecke zählt der gleiche Ort, nicht der gleiche Augenblick: Dort sind beide gleich hoch.
    const theirs = gliding ? rivalHeightAt(x) : other.height;
    const texts = [`${Math.ceil(water)} l`, '0 l', `${kmh(speed)}`, `${kmh(other.speed)}`, tens(height(game)), tens(theirs)];
    texts.forEach((text, i) => (cells[4 + i + Math.floor(i / 2)].textContent = text));
    cells[9].textContent = gliding ? 'Höhe hier' : 'Höhe jetzt';
    table.classList.toggle('now', !gliding && game.state.phase === 'circling' && water > 0 && !dumping);
    const together = !gliding && other.x > NEAR;
    const higher = height(game) - other.height;
    lead.className = (together ? higher < 0 : x < other.x) ? 'lead behind' : 'lead';
    lead.textContent = leadText(x - other.x, higher, together);
  };
}

const drop = (x: number, y: number) => `<path class="water" d="M${x} ${y} q7 10 0 13 q-7 -3 0 -13Z"/>`;
/** Der Flügel aus art.ts, mit Wasser gefüllt */
const tank = (x: number, y: number, turn: number) => `<path class="water" transform="translate(${x} ${y}) rotate(${turn})" d="M-4 -3 L-13 -13 L-11 -13 L4 -3Z"/>`;

const ART = [
  LAND,
  path('M18 72 L366 128'),
  plane(92, 82, 9), label(92, 54, `leer ${DRY} km/h`),
  plane(262, 109, 9), tank(262, 109, 9), label(262, 81, `voll ${WET} km/h`),
  cloud(438, 58, 1.05), up('M392 164 V84'), up('M484 164 V84'),
  spiral(438, 156), plane(442, 92, -4), drop(424, 104), drop(434, 110), drop(444, 105),
  label(178, 191, 'gleich weit, aber schneller'), label(438, 191, 'Wasser ablassen'),
];

export const ballast: LessonView = { art: ART.join(''), live };
