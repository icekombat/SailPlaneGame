import type { LessonId } from '../school/lessons';

/** Einfache Zeichnungen zu den Lektionen. Orange heißt Steigen, Blau heißt Sinken. */

const plane = (x: number, y: number, turn = 0) =>
  `<g transform="translate(${x} ${y}) rotate(${turn})"><path class="plane" d="M-26 2 L-22 -9 L-17 -9 L-14 -1 L6 -4 Q18 -4 24 1 Q14 5 0 4 L-26 4Z"/><path class="wing" d="M-2 -1 L-16 -15 L-10 -15 L8 -1Z"/></g>`;
const cloud = (x: number, y: number, s = 1) =>
  `<path class="cloud" transform="translate(${x} ${y}) scale(${s})" d="M-46 0 Q-58 -14 -40 -22 Q-36 -44 -12 -40 Q4 -56 22 -40 Q44 -40 42 -21 Q58 -14 46 0Z"/>`;
const up = (d: string) => `<path class="up" marker-end="url(#art-up)" d="${d}"/>`;
const down = (d: string) => `<path class="down" marker-end="url(#art-down)" d="${d}"/>`;
const path = (d: string) => `<path class="track" d="${d}"/>`;
const label = (x: number, y: number, text: string) => `<text x="${x}" y="${y}">${text}</text>`;
const bird = (x: number, y: number) => `<path class="bird" d="M${x - 11} ${y - 4} Q${x - 5} ${y - 9} ${x} ${y} Q${x + 5} ${y - 9} ${x + 11} ${y - 4}"/>`;
const sun = (x: number, y: number) => `<circle class="sun" cx="${x}" cy="${y}" r="15"/>`;
const LAND = '<path class="land" d="M0 172 H520 V200 H0Z"/>';
const FLAT = LAND + '<path class="crop" d="M190 172 H330 L316 200 H170Z"/>';
/** Schraube, in der man im Bart nach oben kreist */
const spiral = (x: number, y: number) => path([0, 1, 2].map((n) => `M${x - 34} ${y - n * 28} a34 9 0 0 0 68 0 a34 9 0 0 0 -60 -7`).join(''));

const ART: Record<LessonId, string> = {
  cloud: `${sun(60, 34)}${FLAT}${cloud(260, 62, 1.1)}${up('M232 166 V76')}${up('M260 166 V72')}${up('M288 166 V76')}${down('M150 82 V148')}${down('M370 82 V148')}${spiral(260, 146)}${plane(100, 118, 8)}${label(260, 191, 'warmer Boden')}`,
  blue: `${sun(60, 34)}${FLAT}${up('M232 166 V52')}${up('M260 166 V46')}${up('M288 166 V52')}${down('M150 82 V148')}${down('M370 82 V148')}${bird(238, 34)}${bird(270, 24)}${bird(296, 40)}${spiral(260, 146)}${plane(100, 118, 8)}${label(260, 191, 'warmer Boden')}${label(420, 36, 'keine Wolke, aber Bussarde')}`,
  street: `${LAND}${[80, 200, 320, 440].map((x) => cloud(x, 58, 0.95) + up(`M${x} 150 V112`)).join('')}${path('M20 92 H490')}${plane(256, 90, 0)}${label(260, 191, 'geradeaus, ohne zu kreisen')}`,
  slope: `<path class="land" d="M0 172 H130 Q210 168 270 104 Q310 66 350 70 Q420 84 450 172 H520 V200 H0Z"/>${up('M20 120 H110 Q190 116 246 66')}${up('M20 148 H120 Q200 142 268 84')}${down('M392 66 Q440 90 462 144')}${plane(300, 44, -14)}${label(66, 108, 'Wind')}${label(448, 52, 'dahinter sinkt es')}`,
  wave: `<path class="land" d="M0 172 H20 Q70 160 110 84 Q124 62 140 88 Q176 164 214 172 H520 V200 H0Z"/><path class="air" d="M0 112 Q70 104 116 54 Q136 40 156 70 Q196 146 240 138 Q286 126 316 82 Q340 58 366 84 Q400 128 430 126 Q470 120 500 88"/>${up('M262 150 Q292 130 312 98')}${down('M166 62 Q184 104 208 124')}<path class="cloud" d="M266 40 Q330 8 398 40 Q330 54 266 40Z"/>${plane(288, 82, -24)}${label(56, 96, 'Sturm')}${label(452, 34, 'Linsenwolke')}`,
};

const arrow = (id: string) => `<marker id="art-${id}" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="4" markerHeight="4" orient="auto"><path class="${id}-tip" d="M0 0 L10 5 L0 10Z"/></marker>`;

export function drawLesson(svg: Element, id: LessonId): void {
  svg.setAttribute('viewBox', '0 0 520 200');
  // Nur feste Zeichnungen von oben, nichts davon kommt von außen.
  svg.innerHTML = `<defs>${arrow('up')}${arrow('down')}</defs>${ART[id]}`;
}
