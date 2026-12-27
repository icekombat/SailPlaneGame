import { down, label, plane, up } from './art';
import './slope.css';
import type { LessonView } from './view';

const hill = '<path class="land" d="M0 172 H180 Q260 168 320 104 Q360 66 400 70 Q470 84 500 172 H520 V200 H0Z"/>';
/** Wasser über einen Stein, klein unten links */
const stream = '<rect class="brook" x="16" y="118" width="150" height="72" rx="10"/>'
  + '<path class="water" d="M24 170 Q56 170 70 150 Q90 128 110 150 Q124 170 158 170"/>'
  + '<path class="water" d="M24 156 Q56 156 72 138 Q90 118 108 138 Q124 156 158 156"/>'
  + '<path class="stone" d="M68 178 Q70 154 90 154 Q112 156 114 178Z"/>';
const ART = `${hill}${up('M190 148 Q252 140 312 78')}${up('M150 98 Q232 96 292 52')}${down('M440 60 Q480 84 494 140')}`
  // Weit oben nur noch ein dünner, blasser Pfeil
  + `<path class="faint" d="M170 34 Q240 34 300 24"/>${plane(338, 56, -12)}${stream}${label(91, 111, 'Wasser und Stein')}`
  + `${label(204, 76, 'Wind')}${label(330, 17, 'weit oben: kaum noch')}${label(352, 130, 'Berg')}`;

export const slope: LessonView = { art: ART };
