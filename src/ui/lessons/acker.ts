import { fieldPlan, type Cue } from '../../school/acker';
import { FLARE } from '../../school/landing';
import { down, label, LAND, path, plane } from './art';
import type { Live, LessonView } from './view';
import './landing.css';
import './acker.css';

const fir = (x: number, tall = 1) => `<path class="fir" transform="translate(${x} 172) scale(${tall})" d="M0 -40 L13 -14 H6 L17 0 H-17 L-6 -14 H-13Z"/>`;
const house = (x: number) => `<path class="house" d="M${x} 172 V152 L${x + 14} 140 L${x + 28} 152 V172Z"/><path class="roof" d="M${x - 3} 153 L${x + 14} 139 L${x + 31} 153"/>`;
/** Wald, freies Feld und Häuser: Nur auf dem Feld in der Mitte ist Platz. */
const art = `${LAND}<path class="acker" d="M164 172 H372 L356 200 H148Z"/>
${fir(30)}${fir(62, 1.3)}${fir(98)}${fir(128, 1.15)}${house(400)}${house(442)}${house(484)}
${path('M40 40 L508 62')}${down('M110 46 L236 150 Q250 164 280 164')}
<g transform="translate(104 45) rotate(22) scale(1.6)">${plane(0, 0)}</g>${plane(306, 162, -7)}
${label(410, 40, 'Platz: zu weit')}${label(80, 196, 'Wald: nein')}${label(260, 193, 'freies Feld: ja')}${label(442, 196, 'Häuser: nein')}`;

const [W, H, GROUND] = [240, 88, 78];
/** Höhen sind in der Seitenansicht so viel größer gezeichnet als Strecken. */
const TALLER = 2.4;

/** Wie bei der Landung, nur liegt unten das Feld statt der Bahn. */
const sideView: Live = (root) => {
  const touchScreen = matchMedia('(pointer: coarse)').matches;
  const brakes = touchScreen ? '„Klappen“' : '←';
  const TEXT: Record<Cue, string> = {
    wait: 'Noch warten',
    now: `Jetzt ${brakes} halten!`,
    hurry: `Schnell, ${brakes}!`,
    hold: 'Weiter halten',
    short: `${brakes} loslassen!`,
    flare: `Jetzt ${touchScreen ? '▲' : '↑'} dazu!`,
    late: 'Zu weit',
    down: 'Aufgesetzt',
  };
  root.innerHTML = `<div class="landing acker"><svg viewBox="0 0 ${W} ${H}" aria-hidden="true">
    <rect class="flare"/><path class="ground" d="M0 ${GROUND} H${W}"/><path class="strip"/>
    <path class="glide"/><path class="steep"/><circle r="5"/>
    <path class="me" d="M-13 1 L-11 -5 L-8 -5 L-6 -1 L3 -2 Q10 -2 12 1 Q7 3 0 2Z"/>
  </svg><p><span class="key-glide">ohne</span><span class="key-steep">mit Klappen</span></p><b></b></div>`;
  const box = root.firstElementChild as HTMLElement;
  const part = (selector: string) => box.querySelector(selector)!;
  const set = (selector: string, values: Record<string, string | number>) =>
    Object.entries(values).forEach(([name, value]) => part(selector).setAttribute(name, String(value)));

  return (game) => {
    const { x, height, from, to, touch, glide, cue } = fieldPlan(game);
    // Der Ausschnitt reicht vom Flugzeug bis hinter das Feld und wächst mit dem Näherkommen.
    const right = to + 400;
    const scale = Math.min((W - 22) / Math.max(2600, right - x), 62 / (TALLER * Math.max(1, height)));
    const px = (at: number) => W - (right - at) * scale;
    const py = (h: number) => GROUND - h * scale * TALLER;
    const line = (points: Array<[number, number]>) => `M${points.map(([at, h]) => `${px(at).toFixed(1)} ${py(h).toFixed(1)}`).join(' L')}`;
    box.dataset.cue = cue;
    set('.strip', { d: `M${px(from)} ${GROUND + 2} H${px(to)}` });
    set('.flare', { x: px(from), y: py(FLARE), width: (to - from) * scale, height: GROUND - py(FLARE) });
    set('.glide', { d: line([[x, height], [glide, 0]]) });
    // Unten wird der Weg durch das Abfangen flach.
    set('.steep', { d: line([[x, height], [x + (touch - x) * 0.72, height * 0.12], [touch, 0]]) });
    set('circle', { cx: px(touch), cy: GROUND });
    set('.me', { transform: `translate(${px(x)} ${py(height) - 2}) rotate(${(-game.state.glider.pitch * 60).toFixed(1)}) scale(1.25)` });
    part('b').textContent = game.state.phase === 'circling' ? 'Geradeaus fliegen' : TEXT[cue];
  };
};

export const acker: LessonView = { art, live: sideView };
