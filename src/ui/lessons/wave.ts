import { down, label, plane, up } from './art';
import './wave.css';
import type { LessonView } from './view';

const mountain = '<path class="land" d="M0 172 H20 Q70 160 110 84 Q124 62 140 88 Q176 164 214 172 H520 V200 H0Z"/>';
const air = '<path class="air" d="M0 112 Q70 104 116 54 Q136 40 156 70 Q196 146 240 138 Q286 126 316 82 Q340 58 366 84 Q400 128 430 126 Q470 120 500 88"/>';
/** Glatte Linsenwolke aus drei Schichten */
const lens = [[54, 66], [42, 50], [31, 34]].map(([y, w]) => `<path class="cloud" d="M${332 - w} ${y} Q332 ${y - 22} ${332 + w} ${y} Q332 ${y + 8} ${332 - w} ${y}Z"/>`).join('');
/** Bach mit Stein, dahinter wellt sich das Wasser */
const brook = '<rect class="brook" x="370" y="130" width="138" height="66" rx="10"/>'
  + '<path class="water" d="M378 170 Q388 170 396 162 Q408 150 418 166 Q428 184 438 170 Q448 158 458 170 Q468 182 478 172 Q488 164 500 170"/>'
  + '<path class="stone" d="M394 192 Q396 172 408 172 Q422 174 422 192Z"/>';
const ART = `${mountain}${air}${down('M166 62 Q184 104 208 124')}${up('M262 150 Q292 130 312 98')}${lens}${plane(282, 90, -24)}`
  + `${brook}${label(439, 147, 'Bach und Stein')}${label(46, 96, 'Sturm')}${label(440, 52, 'Linsenwolke')}${label(186, 56, 'erst hinab')}${label(326, 162, 'dann hinauf')}`;

export const wave: LessonView = { art: ART };
