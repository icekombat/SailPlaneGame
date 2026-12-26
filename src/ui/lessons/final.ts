import './final.css';
import { clamp } from '../../core/math';
import { homeward, RESERVE, tens } from '../../school/final';
import { signed } from '../format';
import { cloud, FLAT, label, plane, spiral, sun, up } from './art';
import type { LessonView, Live } from './view';

/** Seitenansicht mit 240 mal 76 Einheiten: links die Ferne, rechts der Platz */
const GROUND = 68;
const FIELD = 196;
const FAR = 10000;
const px = (distance: number) => FIELD - (184 * Math.min(distance, FAR)) / FAR;

const live: Live = (root) => {
  root.innerHTML = `<div class="home"><div><span>Ankunft am Platz</span><b></b></div>
    <svg viewBox="0 0 240 76" aria-hidden="true">
      <path class="ground" d="M0 ${GROUND} H240 V76 H0Z"/><path class="runway" d="M${FIELD} ${GROUND - 1} H236 V${GROUND + 2} H${FIELD}Z"/>
      <path class="goal"/><text class="goal-text" x="238">${RESERVE} m</text>
      <path class="glide"/><path class="self" d="M-11 -4 L-8 -4 L-5 -1 L9 -1 L11 1 L-10 1.5Z M-3 -1 L-7 -6 L-4 -6 L4 -1Z"/>
    </svg><div><span></span><span></span></div></div>`;
  const box = root.firstElementChild!;
  const find = (selector: string) => box.querySelector(selector)!;
  const [number, goal, goalText, glide, self, have, cost] = ['b', '.goal', '.goal-text', '.glide', '.self', 'svg + div span', 'svg + div span + span'].map(find);
  return (game) => {
    const { distance, arrival } = homeward(game);
    const { glider: g } = game.state;
    const height = Math.max(0, g.alt - game.world.heightAt(g.x));
    // Wer sehr hoch steigt, sieht alles etwas kleiner, bleibt aber im Bild.
    const py = (metres: number) => GROUND - (62 * metres) / Math.max(900, height);
    const x = px(distance);
    // Zu tief: Die Linie endet dort, wo der Gleitweg den Boden trifft.
    const reach = arrival < 0 ? clamp(height / (height - arrival), 0, 1) : 1;
    // Farben und Rundung wie auf der Platzkarte
    box.className = `home ${arrival > 120 ? 'ok' : arrival >= 0 ? 'tight' : 'short'}`;
    number.textContent = `${signed(tens(arrival))} m`;
    goal.setAttribute('d', `M${FIELD} ${GROUND} V${py(RESERVE)} H${FIELD + 8}`);
    goalText.setAttribute('y', `${py(RESERVE) + 4}`);
    glide.setAttribute('d', `M${x} ${py(height)} L${x + (FIELD - x) * reach} ${py(Math.max(0, arrival))}`);
    self.setAttribute('transform', `translate(${x} ${py(height)})`);
    // Höhe minus Weg ergibt genau die Zahl darüber.
    have.textContent = `Höhe ${tens(height)} m`;
    cost.textContent = `Weg ${signed(tens(arrival) - tens(height))} m`;
  };
};

const RUNWAY = '<path class="home-runway" d="M418 170 H506 V178 H418Z"/><path class="wing" d="M494 170 V146"/><path class="home-sock" d="M494 145 L474 148 V153 L494 156Z"/>';

export const final: LessonView = {
  art: `${sun(470, 40)}${FLAT}${cloud(96, 50, 1.05)}${up('M66 164 V62')}${up('M126 164 V62')}${spiral(96, 146)}${RUNWAY}`
    + `<path class="home-short" d="M150 134 L330 172"/><path class="home-ok" d="M150 72 L418 128"/><path class="home-spare" d="M412 130 H424 M418 130 V168 M412 168 H424"/>`
    + `${plane(262, 95, 12)}${label(268, 134, 'zu früh los')}${label(300, 72, 'reicht')}${label(372, 152, '200 m')}${label(462, 193, 'Platz')}${label(230, 193, '70 m Höhe je Kilometer')}`,
  live,
};
