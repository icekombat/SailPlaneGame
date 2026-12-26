import type { Game } from '../../core/game';
import { SPEED } from '../../flight/polar';
import { clean, kilometres, minutes, RANGES, runOf, sinkAt, target, type Point } from '../../school/speed';
import { down, label, plane } from './art';
import './speed.css';
import type { LessonView } from './view';

/** Drei Fahrten nebeneinander. Die Pfeile sind maßstäblich zur LS 4: nach vorn die Fahrt, nach unten das Sinken. */
const ahead = (x: number, y: number, length: number) =>
  `<path class="track" d="M${x} ${y} h${length}"/><path d="M${x + length} ${y - 6} l11 6 l-11 6Z" fill="#fff"/>`;
const pace = (x: number, name: string, kmh: number, sink: number, turn: number) =>
  `${ahead(x + 32, 62, kmh * 0.62)}${down(`M${x} 78 v${sink * 28}`)}${plane(x, 62, turn)}${label(x, 32, name)}`;
const art = `<path class="land" d="M0 180 H520 V200 H0Z"/>${pace(62, 'langsam', 68, 0.62, -10)}${pace(200, 'mittel', 100, 0.69, 0)}${pace(352, 'schnell', 195, 2.73, 9)}${label(112, 100, 'sinkt wenig')}${label(250, 100, 'kaum mehr')}${label(424, 128, 'sinkt stark')}`;

/** Ausschnitt der Polare: km/h waagerecht, m/s nach unten, in Einheiten der Zeichnung */
const [WIDTH, HEIGHT] = [242, 112];
const sx = (kmh: number) => ((kmh - 38) / (206 - 38)) * WIDTH;
const sy = (sink: number) => 4 + (sink / 3.1) * (HEIGHT - 22);

const CHART = `<svg viewBox="0 0 ${WIDTH} ${HEIGHT}" aria-hidden="true">
  ${RANGES.map(({ from, to }) => `<rect class="range" x="${sx(from)}" y="0" width="${sx(to) - sx(from)}" height="${HEIGHT - 16}" rx="4"/>`).join('')}
  ${[1, 2, 3].map((v) => `<path class="line" d="M22 ${sy(v)} H${WIDTH}"/><text x="0" y="${sy(v) + 4}">−${v}</text>`).join('')}
  ${[50, 100, 150].map((v) => `<text class="kmh" x="${sx(v)}" y="${HEIGHT - 2}">${v}</text>`).join('')}
  <text x="0" y="11">m/s</text><text x="${WIDTH}" y="${HEIGHT - 2}" text-anchor="end">km/h</text>
  <path class="polar"/><circle class="now" r="5"/>
</svg>`;
const ROW = '<li><i></i><b></b><span></span><span></span></li>';

/** Die Polare entsteht beim Fliegen, darunter steht, was jede Fahrt aus 1.000 m Höhe macht. */
function live(root: HTMLElement): (game: Game) => void {
  root.innerHTML = `<div class="speed-live">${CHART}<div><p>1.000 m Höhe reichen für</p><ul>${ROW.repeat(RANGES.length)}</ul></div></div>`;
  const ranges = [...root.querySelectorAll('.range')];
  const rows = [...root.querySelectorAll('li')];
  const polar = root.querySelector('.polar')!;
  const now = root.querySelector('.now')!;
  let [slowest, fastest] = [Infinity, -Infinity];

  return (game) => {
    const kmh = game.state.glider.speed / SPEED;
    const on = clean(game);
    now.toggleAttribute('hidden', !on);
    if (on) {
      slowest = Math.min(slowest, kmh);
      fastest = Math.max(fastest, kmh);
      const at = (v: number) => `${sx(v).toFixed(1)} ${sy(sinkAt(game, v)).toFixed(1)}`;
      const steps = Array.from({ length: 41 }, (_, i) => at(slowest + ((fastest - slowest) * i) / 40));
      polar.setAttribute('d', `M${steps.join(' L')}`);
      now.setAttribute('transform', `translate(${at(kmh)})`);
    }
    const { points } = runOf(game);
    const goal = target(game);
    ranges.forEach((el, i) => el.setAttribute('class', `range${i < points.length ? ' done' : ''}${goal?.range === i ? ' goal' : ''}`));
    rows.forEach((row, i) => fillRow(row, i, points, goal?.range === i ? goal.part : null));
  };
}

function fillRow(row: Element, i: number, points: readonly Point[], part: number | null): void {
  const [bar, name, time, way] = row.children as unknown as HTMLElement[];
  const p = points[i];
  // Vergleichen lohnt sich erst mit allen drei Fahrten.
  const best = (value: (p: Point) => number) => points.length === RANGES.length && value(p) === Math.max(...points.map(value));
  row.className = part === null ? '' : 'goal';
  bar.style.width = `${(part ?? 0) * 100}%`;
  name.textContent = p ? `${Math.round(p.speed)} km/h` : RANGES[i].name;
  time.textContent = p ? `${Math.round(minutes(p))} min` : '';
  way.textContent = p ? `${Math.round(kilometres(p))} km` : '';
  time.className = p && best(minutes) ? 'best' : '';
  way.className = p && best(kilometres) ? 'best' : '';
}

export const speed: LessonView = { art, live };
