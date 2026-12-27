import { PLANES } from '../../config/planes';
import type { Game } from '../../core/game';
import { curveOf, pointAt, rangeFor } from '../../flight/curve';
import { polarOf, SPEED } from '../../flight/polar';
import { polarChart } from '../polar-chart';
import { ballast as lesson, height, rivalNow, NEAR, TANK, TOP } from '../../school/ballast';
import { cloud, label, LAND, path, plane, up } from './art';
import './ballast.css';
import type { LessonView } from './view';

/** So hoch reichen die Balken, in Metern */
const SCALE = 1000;

/** Die zwei Kurven bleiben stehen, nur der Punkt „du“ wandert. */
const polarWith = (water: number) => polarOf(PLANES.discus, water);
const [EMPTY, FULL] = [0, TANK].map((water) => curveOf(polarWith(water)));

/** Du und das leichte Flugzeug als zwei Höhenbalken */
function live(root: HTMLElement): (game: Game) => void {
  root.innerHTML = `<div class="bw">
    <div class="bw-oben" style="bottom: ${(TOP / SCALE) * 100}%"><span>oben</span></div>
    <div class="bw-bar bw-you"><i></i></div><div class="bw-bar bw-other"><i></i></div>
  </div>
  <div class="bw-names"><span><b>Du</b><small></small></span><span><b>Der andere</b><small>leer</small></span></div>
  <p class="bw-lead"></p><div class="bw-curve" hidden></div>`;
  const find = <T extends Element = HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
  const [mine, theirs] = [find('.bw-you i'), find('.bw-other i')];
  const chart = find('.bw');
  const water = find('.bw-names small');
  const lead = find('.bw-lead');
  const holder = find('.bw-curve');
  const curve = polarChart(holder, { mini: true });
  const range = rangeFor([EMPTY, FULL]);
  let heavy: boolean | null = null;
  let before: { time: number; mine: number; theirs: number } | null = null;
  return (game) => {
    // Hinter der Erklärseite steht das Flugzeug noch am Platz.
    if (game.state.phase === 'ready') return;
    const { x, water: litres = 0, dumping } = game.state.glider;
    const other = rivalNow(game);
    const [a, b] = [height(game), other.height];
    mine.style.height = `${Math.min(100, (a / SCALE) * 100)}%`;
    theirs.style.height = `${Math.min(100, (b / SCALE) * 100)}%`;
    const full = litres > 0 && !dumping;
    water.textContent = dumping ? 'Wasser läuft' : full ? 'voll Wasser' : 'leer';
    mine.classList.toggle('bw-wet', full);
    // Der Pfeil zeigt, wer gerade steigt: Daran sieht man, dass das Gewicht stört.
    const now = game.state.time;
    if (!before || now < before.time) before = { time: now, mine: a, theirs: b };
    else if (now - before.time > 0.8) {
      mine.classList.toggle('bw-rising', a - before.mine > 4);
      theirs.classList.toggle('bw-rising', b - before.theirs > 4);
      before = { time: now, mine: a, theirs: b };
    }
    chart.classList.toggle('bw-now', x > NEAR && game.state.phase === 'circling' && full);
    // Unterwegs zählt, wer vorn ist, im Aufwind, wer höher ist.
    const higher = a - b;
    // Erst wenn man das Tempo gemerkt hat, kommt das Bild dazu.
    holder.hidden = game.state.time - lesson.time < 1;
    const loaded = litres > TANK / 2;
    if (loaded !== heavy) {
      heavy = loaded;
      curve.update({
        range,
        curves: [
          { curve: EMPTY, tone: 'main', faint: loaded, name: 'leer' },
          { curve: FULL, tone: 'wet', faint: !loaded, name: 'voll Wasser' },
        ],
      });
    }
    // Im Kreis liegt man schräg, dort gilt die Kurve für den Geradeausflug nicht.
    curve.you(game.state.phase === 'flying' ? pointAt(polarWith(litres), game.state.glider.speed / SPEED) : null);
    lead.textContent = other.x < NEAR ? (x > other.x + 80 ? 'Du bist voraus' : 'Gleichauf') : Math.abs(higher) < 15 ? 'Gleich hoch' : higher > 0 ? 'Du bist höher' : 'Er ist höher';
    lead.classList.toggle('bw-behind', other.x >= NEAR && higher < -15);
  };
}

const drop = (x: number, y: number, s = 1) => `<path class="water" transform="translate(${x} ${y}) scale(${s})" d="M0 0 q7 10 0 13 q-7 -3 0 -13Z"/>`;
/** Der Flügel aus art.ts, mit Wasser gefüllt */
const tank = (x: number, y: number, turn: number) => `<path class="water" transform="translate(${x} ${y}) rotate(${turn})" d="M-4 -3 L-13 -13 L-11 -13 L4 -3Z"/>`;

/** Ein Wanderer, der seinen Rucksack ausschüttet */
const HIKER = `<g transform="translate(62 168)">
  <path d="M-8 0 L0 -22 L10 0 M0 -22 L-2 -48 M-2 -40 L16 -30" fill="none" stroke="#14263b" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>
  <circle cx="0" cy="-59" r="9" fill="#ffd9b0" stroke="#14263b" stroke-width="2"/>
  <g transform="rotate(-38 -14 -40)"><rect x="-30" y="-54" width="22" height="30" rx="9" fill="#9a5b2c" stroke="#14263b" stroke-width="2.5"/><path d="M-27 -42 h16" stroke="#ffd36b" stroke-width="4"/></g></g>`;

const ART = [
  LAND,
  HIKER, drop(26, 116, 1.2), drop(17, 134), drop(34, 143, 0.9),
  path('M130 70 L300 98'), plane(235, 87, 9), tank(235, 87, 9), label(225, 56, 'voll Wasser: schnell'),
  cloud(418, 46, 1.05), up('M368 164 V76'), up('M486 164 V76'),
  plane(426, 100, -8), drop(402, 112), drop(414, 126), drop(428, 116), drop(392, 134), drop(440, 134),
  label(62, 191, 'wie ein Rucksack'), label(427, 191, 'ausleeren: gut steigen'),
];

export const ballast: LessonView = { art: ART.join(''), live };
