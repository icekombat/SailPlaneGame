import { cloud, label, plane, spiral, up } from './art';
import type { LessonView } from './view';
import './circle.css';

/** Ein Fahrstuhl mit gläserner Wand, darin steht man still und kommt trotzdem nach oben */
const LIFT = `<path class="shaft" d="M70 14 H170 V170 H70Z"/><path class="rope" d="M120 14 V62"/>
<path class="cabin" d="M88 62 H152 V140 H88Z"/>
<g class="person" transform="translate(120 112)"><circle cx="0" cy="-26" r="8"/><path d="M0 -18 V6 M0 6 L-8 26 M0 6 L8 26 M0 -12 L-11 2 M0 -12 L11 2"/></g>`;

const ART = `<path class="land" d="M0 170 H520 V200 H0Z"/>
${LIFT}${up('M188 140 V60')}${label(120, 190, 'stehen bleiben')}
<path class="glow" d="M300 170 V30 H440 V170Z"/>
${cloud(370, 42, 0.85)}${up('M316 164 V66')}${up('M424 164 V66')}${spiral(370, 148)}${plane(372, 76, -8)}
${label(370, 190, 'in der Luft kreisen')}${label(248, 104, 'genauso:')}`;

export const circle: LessonView = { art: ART };
