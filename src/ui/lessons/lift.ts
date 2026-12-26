import type { LessonId } from '../../school/lessons';
import { bird, cloud, down, FLAT, label, LAND, path, plane, spiral, sun, up } from './art';
import type { LessonView } from './view';

const ART = {
  cloud: `${sun(60, 34)}${FLAT}${cloud(260, 62, 1.1)}${up('M232 166 V76')}${up('M260 166 V72')}${up('M288 166 V76')}${down('M150 82 V148')}${down('M370 82 V148')}${spiral(260, 146)}${plane(100, 118, 8)}${label(260, 191, 'warmer Boden')}`,
  blue: `${sun(60, 34)}${FLAT}${up('M232 166 V52')}${up('M260 166 V46')}${up('M288 166 V52')}${down('M150 82 V148')}${down('M370 82 V148')}${bird(238, 34)}${bird(270, 24)}${bird(296, 40)}${spiral(260, 146)}${plane(100, 118, 8)}${label(260, 191, 'warmer Boden')}${label(420, 36, 'keine Wolke, aber Bussarde')}`,
  street: `${LAND}${[80, 200, 320, 440].map((x) => cloud(x, 58, 0.95) + up(`M${x} 150 V112`)).join('')}${path('M20 92 H490')}${plane(256, 90, 0)}${label(260, 191, 'geradeaus, ohne zu kreisen')}`,
  slope: `<path class="land" d="M0 172 H130 Q210 168 270 104 Q310 66 350 70 Q420 84 450 172 H520 V200 H0Z"/>${up('M20 120 H110 Q190 116 246 66')}${up('M20 148 H120 Q200 142 268 84')}${down('M392 66 Q440 90 462 144')}${plane(300, 44, -14)}${label(66, 108, 'Wind')}${label(448, 52, 'dahinter sinkt es')}`,
  wave: `<path class="land" d="M0 172 H20 Q70 160 110 84 Q124 62 140 88 Q176 164 214 172 H520 V200 H0Z"/><path class="air" d="M0 112 Q70 104 116 54 Q136 40 156 70 Q196 146 240 138 Q286 126 316 82 Q340 58 366 84 Q400 128 430 126 Q470 120 500 88"/>${up('M262 150 Q292 130 312 98')}${down('M166 62 Q184 104 208 124')}<path class="cloud" d="M266 40 Q330 8 398 40 Q330 54 266 40Z"/>${plane(288, 82, -24)}${label(56, 96, 'Sturm')}${label(452, 34, 'Linsenwolke')}`,
};

export const lift = Object.fromEntries(Object.entries(ART).map(([id, drawing]) => [id, { art: drawing }])) as Record<keyof typeof ART & LessonId, LessonView>;
