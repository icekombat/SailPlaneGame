import './final.css';
import { clamp } from '../../core/math';
import { homeward } from '../../school/final';
import { cloud, FLAT, plane, spiral, sun, up } from './art';
import type { LessonView, Live } from './view';

/** Seitenansicht ohne Zahlen, die stehen schon auf der Karte: Reicht die Linie bis zum Platz? */
const GROUND = 62;
const FIELD = 196;
const FAR = 10000;
const px = (distance: number) => FIELD - (184 * Math.min(distance, FAR)) / FAR;

const live: Live = (root) => {
  root.innerHTML = `<div class="home">
    <svg viewBox="0 0 240 70" aria-hidden="true">
      <path class="ground" d="M0 ${GROUND} H240 V70 H0Z"/><path class="runway" d="M${FIELD} ${GROUND - 1} H236 V${GROUND + 2} H${FIELD}Z"/>
      <path class="house" d="M214 ${GROUND - 2} v-12 l9 -7 l9 7 v12Z"/>
      <path class="glide"/><path class="end"/><path class="self" d="M-11 -4 L-8 -4 L-5 -1 L9 -1 L11 1 L-10 1.5Z M-3 -1 L-7 -6 L-4 -6 L4 -1Z"/>
    </svg><p></p></div>`;
  const box = root.firstElementChild!;
  const find = (selector: string) => box.querySelector(selector)!;
  const [glide, end, self, text] = ['.glide', '.end', '.self', 'p'].map(find);
  return (game) => {
    const { distance, arrival } = homeward(game);
    const { glider: g } = game.state;
    const height = Math.max(0, g.alt - game.world.heightAt(g.x));
    // Wer sehr hoch steigt, sieht alles etwas kleiner, bleibt aber im Bild.
    const py = (metres: number) => GROUND - (56 * metres) / Math.max(900, height);
    const x = px(distance);
    // Zu tief: Die Linie endet dort, wo der Gleitweg den Boden trifft.
    const reach = arrival < 0 ? clamp(height / (height - arrival), 0, 1) : 1;
    const tip = x + (FIELD - x) * reach;
    // Die Farben wechseln genau wie auf der Platzkarte.
    const tone = arrival > 120 ? 'ok' : arrival > -50 ? 'tight' : 'short';
    box.className = `home ${tone}`;
    glide.setAttribute('d', `M${x} ${py(height)} L${tip} ${py(Math.max(0, arrival))}`);
    end.setAttribute('d', arrival < 0 ? `M${tip} ${GROUND} m-5 -5 l10 10 m0 -10 l-10 10` : '');
    self.setAttribute('transform', `translate(${x} ${py(height)})`);
    text.textContent = arrival < 0 ? 'Deine Höhe reicht noch nicht' : tone === 'ok' ? 'Reicht, mit Höhe übrig!' : 'Reicht nur ganz knapp';
  };
};

const big = (x: number, y: number, text: string) => `<text class="big" x="${x}" y="${y}">${text}</text>`;
/** Tankuhr wie im Auto, die hier die Höhe anzeigt */
const GAUGE = '<g transform="translate(238 56)"><circle class="gauge" r="42"/><path class="gauge-low" d="M-30 14 A33 33 0 0 1 -29 -16"/><path class="gauge-full" d="M16 -29 A33 33 0 0 1 30 14"/><path class="needle" d="M0 6 L22 -18"/><circle class="hub" r="5"/><text class="gauge-text" y="29">Höhe</text></g>';
const HOUSE = '<path class="house" d="M424 172 V140 L450 118 L476 140 V172Z"/><path class="door" d="M443 172 V150 H457 V172Z"/><path class="wing" d="M500 172 V136"/><path class="sock" d="M501 135 L482 139 V145 L501 147Z"/>';

export const final: LessonView = {
  art: `${sun(486, 34)}${FLAT}${cloud(90, 46, 1.05)}${up('M56 164 V66')}${up('M124 164 V66')}${spiral(90, 146)}${HOUSE}`
    + `<path class="home-ok" d="M134 88 Q300 106 420 156"/>${plane(330, 118, 13)}${GAUGE}${big(90, 193, 'erst steigen')}${big(330, 193, 'dann nach Hause')}`,
  live,
};
