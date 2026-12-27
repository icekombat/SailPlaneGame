import { FLARE, landingPlan, trying, type Cue } from '../../school/landing';
import { down, label, LAND, path, plane } from './art';
import type { Live, LessonView } from './view';
import './landing.css';

const wheel = (x: number) => `<circle class="bike" cx="${x}" cy="52" r="13"/>`;
/** Fahrrad mit Hand an der Bremse: Das bremst das Tempo. */
const BIKE = `<rect class="note" x="10" y="8" width="150" height="88" rx="10"/>${wheel(62)}${wheel(108)}<path class="bike" d="M62 52 L78 30 H102 L108 52 M78 30 L87 52 H62 M87 52 L102 30 L100 22 H111 M72 27 H83"/><circle class="grip" cx="111" cy="22" r="5"/>${label(85, 84, 'bremst dein Tempo')}`;
/** Großes Flugzeug mit ausgefahrenen Klappen über der Bahn */
const art = `${LAND}<path class="runway" d="M268 172 H500 V180 H268Z"/>
${BIKE}
${path('M222 40 L504 66')}${down('M222 54 L352 152 Q368 165 396 166')}
<g transform="translate(212 46) rotate(26) scale(1.7)">${plane(0, 0)}<path class="flaps" d="M-9 -18 H-4 V-3 H-9Z M-9 5 H-4 V17 H-9Z"/></g>
${plane(436, 163, -7)}
${label(430, 46, 'ohne Klappen: zu weit')}${label(196, 122, 'Klappen bremsen')}${label(196, 142, 'deine Höhe')}${label(404, 134, 'unten Nase hoch')}${label(384, 195, 'Landebahn')}`;

const [W, H, GROUND] = [240, 88, 78];
/** Höhen sind in der Seitenansicht so viel größer gezeichnet als Strecken. */
const TALLER = 2.4;

export const sideView: Live = (root) => {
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
    // Beim Ausprobieren weit vor dem Platz ist nichts falsch.
    const shown: Cue = trying(game) ? 'wait' : cue;
    box.dataset.cue = shown;
    set('.runway', { d: `M${px(from)} ${GROUND + 2} H${px(to)}` });
    set('.flare', { x: px(from), y: py(FLARE), width: (to - from) * scale, height: GROUND - py(FLARE) });
    set('.glide', { d: line([[x, height], [glide, 0]]) });
    // Unten wird der Weg durch das Abfangen flach.
    set('.steep', { d: line([[x, height], [x + (touch - x) * 0.72, height * 0.12], [touch, 0]]) });
    set('circle', { cx: px(touch), cy: GROUND });
    set('.me', { transform: `translate(${px(x)} ${py(height) - 2}) rotate(${(-game.state.glider.pitch * 60).toFixed(1)}) scale(1.25)` });
    part('b').textContent = game.state.phase === 'circling' ? 'Geradeaus fliegen' : trying(game) ? 'Nur ausprobieren' : TEXT[shown];
  };
};

export const landing: LessonView = { art, live: sideView };
