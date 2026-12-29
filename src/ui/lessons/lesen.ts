import { cloud as puff, label, LAND, path } from './art';
import type { LessonView } from './view';
import './lesen.css';

/** Eine Wolke, deren Ränder sich in Fetzen lösen */
const shred = (x: number, y: number, parts: readonly (readonly [number, number, number, number])[]) =>
  `<g class="lesen-fetzen" transform="translate(${x} ${y})">${parts.map(([cx, cy, rx, ry]) => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}"/>`).join('')}</g>`;

// Ein Leben von links nach rechts: jung, groß und ausfransend, zerrupft.
const ART = `${LAND}
${puff(80, 92, 0.6)}<path class="lesen-base" d="M52 93 H108"/>
${puff(258, 92, 1.25)}${shred(258, 92, [[-70, -6, 10, 5], [72, -12, 12, 6], [86, 2, 7, 4], [-84, 6, 6, 3], [44, 8, 14, 5], [-40, 10, 9, 4]])}
${shred(438, 76, [[-30, 4, 16, 7], [-4, -8, 20, 9], [26, -2, 15, 7], [6, 14, 10, 4], [46, 12, 8, 4], [-48, -6, 8, 4], [20, -24, 7, 4]])}
${path('M128 126 H188')}${path('M332 126 H392')}
${label(80, 30, 'jung: wächst')}${label(258, 30, 'alt: franst aus')}${label(438, 30, 'vorbei')}
${label(80, 158, 'steigt')}${label(438, 158, 'sinkt')}`;

export const lesen: LessonView = { art: ART };
