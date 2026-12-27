import './glide.css';
import { PLANES } from '../../config/planes';
import { TUNING } from '../../config/tuning';
import { aloneSince } from '../../school/lesson';
import { glide as lesson, glideOf, GOAL, HEIGHT, rivalFlight, type Glide } from '../../school/glide';
import { LAND } from './art';
import type { Live, LessonView } from './view';

const big = (x: number, y: number, text: string) => `<text class="big" x="${x}" y="${y}">${text}</text>`;
/** Gefalteter Papierflieger, Spitze nach rechts */
const paper = (x: number, y: number, turn: number, tone: string) =>
  `<g class="paper ${tone}" transform="translate(${x} ${y}) rotate(${turn})"><path d="M22 0 L-20 -13 L-12 0Z"/><path d="M22 0 L-12 0 L-16 9Z"/></g>`;

/** Zwei Papierflieger vom Balkon: Der bessere landet weiter weg. */
const ART = `${LAND}
  <path class="house" d="M8 172 V44 L48 18 L88 44 V172Z"/><path class="window" d="M26 62 H52 V98 H26Z M26 122 H52 V150 H26Z"/>
  <circle class="head" cx="92" cy="58" r="9"/><path class="body" d="M92 67 V92 M92 74 L108 68"/>
  <path class="balcony" d="M70 92 H112 M74 92 V76 M86 92 V76 M98 92 V76 M110 92 V76 M72 76 H112"/>
  <path class="fly old" d="M112 66 Q200 66 262 168"/><path class="fly mine" d="M112 62 Q300 48 480 166"/>
  ${paper(216, 108, 40, 'old')}${paper(338, 83, 18, 'mine')}
  ${big(262, 193, 'gut')}${big(474, 193, 'besser')}`;

/** Bild von der Seite, ohne Zahlen: Wo die Linie den Boden trifft, ist Schluss. Die Höhe ist stark vergrößert. */
const [WIDTH, GROUND, TOP] = [300, 80, 14];
const px = (km: number) => 12 + Math.max(0, Math.min(km, 21.5)) * 13;
const py = (height: number) => GROUND - (Math.max(0, height) / HEIGHT) * (GROUND - TOP);
const point = (km: number, height: number) => `${px(km).toFixed(1)} ${py(height).toFixed(1)}`;
/** Alle so viele Kilometer ein Punkt, das reicht für eine glatte Linie. */
const EVERY = 0.15;

/** Das Bild zum Merken: 1 km hoch, so viele km weit. Es kommt erst, wenn man die Linie selbst erlebt hat. */
const FAR = PLANES.ls4.polar.glide;
const bar = (who: string, glide: number, cls: string) =>
  `<p class="${cls}"><i style="width:${((glide / FAR) * 100).toFixed(0)}%"></i><span>${who}: ${Math.floor(glide)} km weit</span></p>`;
const RECAP = `<div class="reach" hidden><b>Aus 1 km Höhe:</b>${bar('du', FAR, 'mine')}${bar('altes', PLANES.k8.polar.glide, 'other')}</div>`;

const live: Live = (root) => {
  const other = rivalFlight();
  root.innerHTML = `<div class="glide-live">
    <svg viewBox="0 0 ${WIDTH} 96" aria-hidden="true">
      <path class="ground" d="M0 ${GROUND} H${WIDTH}"/><path class="field" d="M${px(GOAL)} ${GROUND} h26"/>
      <path class="flag" d="M${px(GOAL)} ${GROUND} v-24 l16 5 l-16 5"/><text x="${px(GOAL) + 10}" y="95">Platz</text>
      <path class="other ahead"/><path class="other"/><path class="tank"/><path class="mine ahead"/><path class="mine"/>
      <circle class="other" r="4"/><circle class="mine" r="5"/><path class="end"/>
    </svg>
    <p class="who"><span class="mine">du</span><span class="other">altes Flugzeug</span></p>
    <p class="verdict"></p>${RECAP}</div>`;
  const find = <T extends Element>(selector: string) => root.querySelector<T>(selector)!;
  const [otherAhead, otherFlown] = [find('path.other.ahead'), find('path.other:not(.ahead)')];
  const [mineAhead, mineFlown] = [find('path.mine.ahead'), find('path.mine:not(.ahead)')];
  const [otherDot, mineDot, tank, end, verdict, box] = ['circle.other', 'circle.mine', '.tank', '.end', '.verdict', '.glide-live'].map((s) => find(s));
  const move = (dot: Element, now: Glide) => {
    dot.setAttribute('cx', `${px(now.km)}`);
    dot.setAttribute('cy', `${py(now.height)}`);
  };
  let trail = `M${point(0, HEIGHT)}`;
  let otherTrail = trail;
  let last = 0;
  return (game) => {
    // Nach dem Ende bleibt das letzte Bild stehen.
    if (game.state.phase !== 'flying') return;
    find<HTMLElement>('.reach').hidden = aloneSince(game) === null;
    const now = glideOf(game);
    const step = Math.round((game.state.time - lesson.time) / TUNING.step) - 1;
    const old = other[Math.min(other.length - 1, Math.max(0, step))];
    if (now.km - last > EVERY) {
      last = now.km;
      trail += ` L${point(now.km, now.height)}`;
      otherTrail += ` L${point(old.km, old.height)}`;
    }
    mineFlown.setAttribute('d', `${trail} L${point(now.km, now.height)}`);
    mineAhead.setAttribute('d', `M${point(now.km, now.height)} L${point(now.reach, 0)}`);
    otherFlown.setAttribute('d', `${otherTrail} L${point(old.km, old.height)}`);
    otherAhead.setAttribute('d', `M${point(old.km, old.height)} L${point(other.at(-1)!.km, 0)}`);
    tank.setAttribute('d', `M${point(now.km, 0)} V${py(now.height)}`);
    end.setAttribute('d', `M${point(now.reach, 0)} m-6 -6 l12 12 m0 -12 l-12 12`);
    move(mineDot, now);
    move(otherDot, old);
    // Bei der Frage vor dem Start verrät das Bild noch nichts.
    const asking = step < 0;
    box.classList.toggle('asking', asking);
    if (asking) {
      box.classList.remove('short');
      verdict.textContent = 'Wer kommt weiter?';
      return;
    }
    const enough = now.reach >= GOAL;
    box.classList.toggle('short', !enough);
    verdict.textContent = enough ? 'Deine Höhe reicht bis zum Platz' : 'So reicht deine Höhe nicht bis zum Platz';
  };
};

export const glide: LessonView = { art: ART, live };
