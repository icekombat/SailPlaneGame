import './glide.css';
import { PLANES } from '../../config/planes';
import { TUNING } from '../../config/tuning';
import { glide as lesson, glideOf, GOAL, HEIGHT, rivalFlight, type Glide } from '../../school/glide';
import { km } from '../format';
import { label, LAND, path, plane } from './art';
import type { Live, LessonView } from './view';

/** Drei Gleitwege aus derselben Höhe. Die Weiten stimmen untereinander, die Höhe ist vergrößert. */
const FROM = { x: 40, y: 30 };
const way = (name: string, glide: number) => {
  const wide = glide * 6.2;
  const deep = 172 - FROM.y;
  return `${path(`M${FROM.x} ${FROM.y} l${wide} ${deep}`)}${plane(FROM.x + wide * 0.76, FROM.y + deep * 0.76, 10)}${label(FROM.x + wide, 191, `${name}: ${glide} km`)}`;
};
const ART = `${LAND}${way('K 8', PLANES.k8.polar.glide)}${way('LS 4', Math.floor(PLANES.ls4.polar.glide))}${way('eta', PLANES.eta.polar.glide)}<path class="air" d="M${FROM.x} ${FROM.y} V170"/>${label(FROM.x + 32, 160, '1.000 m')}`;

/** Bild von der Seite: 1 Kilometer sind 10 Einheiten, die Höhe ist auch hier vergrößert. */
const WIDTH = 210;
const GROUND = 62;
const point = (kilometres: number, height: number) => `${(4 + kilometres * 10).toFixed(1)} ${(GROUND - (height / HEIGHT) * 54).toFixed(1)}`;
/** Alle so viele Kilometer ein Punkt, das reicht für eine glatte Linie. */
const EVERY = 0.15;

const live: Live = (root) => {
  const other = rivalFlight();
  root.innerHTML = `<div class="glide-live">
    <svg viewBox="0 0 ${WIDTH + 8} 66" aria-hidden="true">
      <path class="ground" d="M${point(0, 0)} L${point(WIDTH / 10, 0)}"/>
      <path class="goal" d="M${point(GOAL, 0)} v-20"/><path class="flag" d="M${point(GOAL, 0)} m0 -20 l9 3.5 l-9 3.5z"/>
      <path class="other ahead"/><path class="other"/><path class="mine ahead"/><path class="mine"/>
      <circle class="other" r="3"/><circle class="mine" r="3.5"/>
    </svg>
    <dl>
      <dt class="mine">LS 4</dt><dd><b></b></dd><dd class="reach"></dd>
      <dt class="other">K 8</dt><dd><b>1 : ${PLANES.k8.polar.glide}</b></dd><dd class="reach">${km(other.at(-1)!.km)} km weit</dd>
    </dl></div>`;
  const all = <T extends Element>(selector: string) => [...root.querySelectorAll<T>(selector)];
  const [otherAhead, otherFlown, mineAhead, mineFlown] = all<SVGPathElement>('path.other, path.mine');
  const [otherDot, mineDot] = all<SVGCircleElement>('circle');
  const ratio = root.querySelector('b')!;
  const reach = root.querySelector('.reach')!;
  const draw = (ahead: Element, flown: Element, dot: Element, trail: string, now: Glide, end: number) => {
    const here = point(now.km, now.height);
    const [x, y] = here.split(' ');
    ahead.setAttribute('d', `M${here} L${point(end, 0)}`);
    flown.setAttribute('d', `${trail} L${here}`);
    dot.setAttribute('cx', x);
    dot.setAttribute('cy', y);
  };
  let trail = `M${point(0, HEIGHT)}`;
  let last = 0;
  return (game) => {
    // Nach dem Ende bleibt das letzte Bild stehen.
    if (game.state.phase !== 'flying' && game.state.phase !== 'circling') return;
    const now = glideOf(game);
    if (now.km - last > EVERY) {
      last = now.km;
      trail += ` L${point(now.km, now.height)}`;
    }
    draw(mineAhead, mineFlown, mineDot, trail, now, now.reach);
    const step = Math.round((game.state.time - lesson.time) / TUNING.step) - 1;
    const k8 = other[Math.min(other.length - 1, Math.max(0, step))];
    draw(otherAhead, otherFlown, otherDot, `M${point(0, HEIGHT)}`, k8, other.at(-1)!.km);
    ratio.textContent = `1 : ${Math.round(now.ratio)}`;
    reach.textContent = `${km(now.reach)} km weit`;
  };
};

export const glide: LessonView = { art: ART, live };
