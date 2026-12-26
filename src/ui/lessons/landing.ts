import { FLARE, landingPlan, type Cue } from '../../school/landing';
import { down, label, LAND, path, plane } from './art';
import type { Live, LessonView } from './view';
import './landing.css';

const art = `${LAND}<path class="runway" d="M262 172 H474 V179 H262Z"/>
${path('M74 44 L506 92')}${down('M150 56 L300 146 Q326 162 366 165')}
${plane(74, 42, 6)}${plane(410, 161, -9)}
${label(388, 62, 'ohne Klappen: zu weit')}${label(152, 118, 'mit Bremsklappen')}${label(322, 134, 'abfangen')}${label(368, 194, 'Landebahn')}`;

const [W, H, GROUND] = [240, 88, 78];
/** Höhen sind in der Seitenansicht so viel größer gezeichnet als Strecken. */
const TALLER = 2.4;

const live: Live = (root) => {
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
    lost: 'Zu kurz',
    down: 'Aufgesetzt',
  };
  root.innerHTML = `<div class="landing"><svg viewBox="0 0 ${W} ${H}" aria-hidden="true">
    <rect class="flare"/><path class="ground" d="M0 ${GROUND} H${W}"/><path class="runway"/>
    <path class="glide"/><path class="steep"/><circle r="5"/>
    <path class="me" d="M-13 1 L-11 -5 L-8 -5 L-6 -1 L3 -2 Q10 -2 12 1 Q7 3 0 2Z"/>
  </svg><p><span class="key-glide">ohne</span><span class="key-steep">mit Klappen</span></p><b></b></div>`;
  const box = root.firstElementChild as HTMLElement;
  const part = (selector: string) => box.querySelector(selector)!;
  const set = (selector: string, values: Record<string, string | number>) =>
    Object.entries(values).forEach(([name, value]) => part(selector).setAttribute(name, String(value)));

  return (game) => {
    const { x, height, from, to, touch, glide, cue } = landingPlan(game);
    // Der Ausschnitt reicht vom Flugzeug bis hinter die Bahn und wächst mit dem Näherkommen.
    const right = to + 500;
    const scale = Math.min((W - 22) / Math.max(2600, right - x), 62 / (TALLER * Math.max(1, height)));
    const px = (at: number) => W - (right - at) * scale;
    const py = (h: number) => GROUND - h * scale * TALLER;
    const line = (points: Array<[number, number]>) => `M${points.map(([at, h]) => `${px(at).toFixed(1)} ${py(h).toFixed(1)}`).join(' L')}`;
    box.dataset.cue = cue;
    set('.runway', { d: `M${px(from)} ${GROUND + 2} H${px(to)}` });
    set('.flare', { x: px(from), y: py(FLARE), width: (to - from) * scale, height: GROUND - py(FLARE) });
    set('.glide', { d: line([[x, height], [glide, 0]]) });
    // Unten wird der Weg durch das Abfangen flach.
    set('.steep', { d: line([[x, height], [x + (touch - x) * 0.72, height * 0.12], [touch, 0]]) });
    set('circle', { cx: px(touch), cy: GROUND });
    set('.me', { transform: `translate(${px(x)} ${py(height) - 2}) rotate(${(-game.state.glider.pitch * 60).toFixed(1)}) scale(1.25)` });
    part('b').textContent = game.state.phase === 'circling' ? 'Geradeaus fliegen' : TEXT[cue];
  };
};

export const landing: LessonView = { art, live };
