import { label } from './art';
import type { LessonView } from './view';
import './advanced.css';

/** Ein Flügel von der Seite, hinten mit beweglicher Klappe. */
const wing = (y: number, tilt: number) =>
  `<path class="full" d="M120 ${y} C150 ${y - 26} 230 ${y - 16} 290 ${y} C230 ${y + 6} 160 ${y + 8} 120 ${y}Z"/><path class="way" d="M290 ${y} l60 ${tilt}"/>`;

const ART = `${wing(46, 22)}${wing(108, 0)}${wing(170, -18)}
${label(430, 46, 'Kreisen')}${label(430, 108, 'Gleiten')}${label(430, 170, 'Schnell')}`;

export const klappen: LessonView = { art: ART };
