import { down, label, plane, up } from './art';
import type { LessonView } from './view';

const ART = `<path class="land" d="M0 172 H20 Q70 160 110 84 Q124 62 140 88 Q176 164 214 172 H520 V200 H0Z"/><path class="air" d="M0 112 Q70 104 116 54 Q136 40 156 70 Q196 146 240 138 Q286 126 316 82 Q340 58 366 84 Q400 128 430 126 Q470 120 500 88"/>${up('M262 150 Q292 130 312 98')}${down('M166 62 Q184 104 208 124')}<path class="cloud" d="M266 40 Q330 8 398 40 Q330 54 266 40Z"/>${plane(288, 82, -24)}${label(56, 96, 'Sturm')}${label(452, 34, 'Linsenwolke')}`;

export const wave: LessonView = { art: ART };
