import { PLANES } from '../../config/planes';
import type { Game } from '../../core/game';
import { curveOf, rangeFor } from '../../flight/curve';
import { polarOf } from '../../flight/polar';
import { polarChart, type ChartDot } from '../polar-chart';
import { atRing, CATCH, kilometres, MIDDLE, RANGES, runOf, sinkAt, speedOf } from '../../school/speed';
import { LAND, plane } from './art';
import './speed.css';
import type { LessonView, Live } from './view';

const big = (x: number, y: number, text: string) => `<text class="big" x="${x}" y="${y}">${text}</text>`;
/** Radfahrer mit Lenker nach rechts. `bend` duckt ihn. */
const rider = (x: number, bend: number) =>
  `<g transform="translate(${x} 148)"><circle class="wheel" cx="-28" r="22"/><circle class="wheel" cx="28" r="22"/>
  <path class="frame" d="M-28 0 L-10 -26 H18 L2 0Z M2 0 L-14 -32 M18 -26 L28 0 M18 -26 L22 -36"/>
  <path class="body" d="M-12 -34 L${bend} ${-66 + bend} L22 -36 M-12 -34 L8 -18 L2 0"/><circle class="head" cx="${bend + 7}" cy="${-77 + bend}" r="10"/></g>`;
const SNAIL = '<path class="snail-foot" d="M20 168 H68 Q78 168 78 154"/><circle class="snail" cx="46" cy="155" r="14"/><path class="shell" d="M46 155 q7 0 6 -6 q-2 -9 -12 -6"/><path class="snail-foot" d="M78 154 l-4 -12 M78 154 l6 -11"/>';
const ART = `${LAND}${SNAIL}${rider(130, -2)}${rider(405, 14)}
  <path class="speedlines" d="M318 92 H352 M310 112 H348 M322 132 H344"/>
  <path class="sweat" d="M452 66 q-6 10 0 12 q6 -2 0 -12Z M470 86 q-6 10 0 12 q6 -2 0 -12Z"/>
  ${plane(262, 62, 4)}${big(118, 193, 'trödeln')}${big(410, 193, 'rasen')}${big(262, 130, 'Wie schnell?')}`;

/** Seitenansicht: links oben das Flugzeug, unten der Boden. Die Höhe ist stark vergrößert. */
const [START, TOP, GROUND] = [22, 20, 92];
/** 1.000 m Höhe: so viele Einheiten weit je Kilometer */
const px = (km: number) => START + km * 6.6;
/** Beim Flug zum Ring hängt er hier */
const [RING_X, RING_Y] = [262, 62];
const TONES = ['slow', 'fast', 'mid'] as const;
const GLIDER = 'M-13 1 L-11 -6 L-8 -6 L-6 -1 L3 -2 Q9 -2 12 1 Q7 3 0 2 L-13 2Z M-1 -1 L-8 -8 L-5 -8 L4 -1Z';

const CURVE = curveOf(polarOf(PLANES.ls4));
/** So stehen die Beschriftungen der drei Punkte, ohne sich zu treffen */
const SIDES = ['left', 'left', 'below'] as const;

const live: Live = (root) => {
  root.innerHTML = `<div class="speed-live">
    <svg viewBox="0 0 326 112" aria-hidden="true">
      <path class="ground" d="M0 ${GROUND} H326"/>
      <g class="flags">${RANGES.map((r, i) => `<g class="flag ${TONES[i]}" visibility="hidden"><path d="M0 ${GROUND} v-26 l17 6 l-17 6"/><text y="${i === MIDDLE ? GROUND - 33 : 108}">${r.name}</text></g>`).join('')}</g>
      <g class="way" visibility="hidden"><ellipse class="ring" cx="${RING_X}" cy="${RING_Y}" rx="7" ry="14"/><text x="${RING_X}" y="108">Ziel</text><path class="trail"/></g>
      <path class="line"/><path class="end"/><path class="self" d="${GLIDER}"/>
    </svg>
    <p></p><div class="speed-curve" hidden></div></div>`;
  const chart = polarChart(root.querySelector<HTMLElement>('.speed-curve')!, { toggle: true });
  let shown = 0;
  const find = (selector: string) => root.querySelector(selector)!;
  const [line, end, self, way, trail, flags, ring, text, box] = ['.line', '.end', '.self', '.way', '.trail', '.flags', '.ring', 'p', '.speed-live'].map(find);
  const marks = [...root.querySelectorAll('.flag')];
  let flown = `M${START} ${TOP}`;

  const cross = (x: number) => end.setAttribute('d', `M${x} ${GROUND} m-6 -6 l12 12 m0 -12 l-12 12`);
  const turned = (x: number, y: number, game: Game) => self.setAttribute('transform', `translate(${x} ${y}) rotate(${(-game.state.glider.pitch * 180) / Math.PI})`);

  return (game) => {
    if (game.state.phase !== 'flying') return;
    const { points, ring: goal, chart: stage } = runOf(game);
    if (stage !== shown) {
      shown = stage;
      root.querySelector<HTMLElement>('.speed-curve')!.hidden = !stage;
      if (stage) {
        const dots = points.map((at, i): ChartDot => ({ at, tone: TONES[i], side: SIDES[i], label: i === MIDDLE && stage === 2 ? '' : RANGES[i].name }));
        chart.update({ range: rangeFor([CURVE]), curves: [{ curve: CURVE, tone: 'main' }], dots, line: stage === 2, far: stage === 2, draw: stage === 1 });
      }
    }
    root.querySelector('.speed-live')!.classList.toggle('charted', !!stage);
    if (stage) return;
    flags.setAttribute('display', goal ? 'none' : 'inline');
    way.setAttribute('visibility', goal ? 'visible' : 'hidden');
    const speed = speedOf(game);
    if (!goal) {
      // Wo landet man, wenn man so weiterfliegt?
      const x = px(kilometres({ speed, sink: sinkAt(game, speed) }));
      line.setAttribute('d', `M${START} ${TOP} L${x} ${GROUND}`);
      cross(x);
      turned(START, TOP, game);
      marks.forEach((flag, i) => {
        flag.setAttribute('visibility', points[i] ? 'visible' : 'hidden');
        if (points[i]) flag.setAttribute('transform', `translate(${px(kilometres(points[i]))} 0)`);
      });
      box.className = 'speed-live';
      text.textContent = 'Gelbe Linie: Hier kommst du unten an';
      return;
    }
    const { from } = goal;
    const [wide, deep] = [goal.x - from.x, from.alt - goal.alt];
    const sx = (x: number) => START + ((x - from.x) / wide) * (RING_X - START);
    const sy = (alt: number) => TOP + ((from.alt - alt) / deep) * (RING_Y - TOP);
    const { glider: g } = game.state;
    const here = [sx(g.x), Math.min(GROUND, sy(g.alt))];
    const arrive = atRing(game);
    const [x, y] = [RING_X, sy(arrive)];
    // Geht die Linie vorher in den Boden, endet sie dort.
    const part = y > GROUND ? (GROUND - here[1]) / (y - here[1]) : 1;
    const tip = [here[0] + (x - here[0]) * part, here[1] + (y - here[1]) * part];
    flown += ` L${here[0].toFixed(1)} ${here[1].toFixed(1)}`;
    trail.setAttribute('d', flown);
    line.setAttribute('d', `M${here[0]} ${here[1]} L${tip[0]} ${tip[1]}`);
    if (part < 1) cross(tip[0]);
    else end.setAttribute('d', '');
    turned(here[0], here[1], game);
    const hit = arrive >= goal.alt - CATCH;
    ring.classList.toggle('hit', hit);
    box.className = `speed-live ${hit ? 'ok' : 'short'}`;
    text.textContent = hit ? 'Deine Linie geht durch den Ring' : 'Deine Linie geht unter dem Ring durch';
  };
};

export const speed: LessonView = { art: ART, live };
