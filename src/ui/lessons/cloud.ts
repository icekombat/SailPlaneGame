import { cloud as puff, down, FLAT, label, plane, spiral, sun, up } from './art';
import type { LessonView } from './view';
import './cloud.css';

/** Eine Wolke, die in Fetzen zerfällt */
const ragged = (x: number, y: number) =>
  `<g class="ragged" transform="translate(${x} ${y})">${[[-30, 0, 17, 7], [-6, -12, 20, 9], [24, -4, 16, 7], [6, 6, 11, 5], [44, 8, 9, 4], [-48, -10, 8, 4], [22, -22, 7, 4]]
    .map(([cx, cy, rx, ry]) => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}"/>`).join('')}</g>`;

// Sonne wärmt den Boden, die warme Luft steigt, und oben sitzt die Wolke wie ein Deckel darauf.
const ART = `${sun(40, 30)}${FLAT}${puff(260, 66, 1.35)}<path class="base" d="M198 67 H322"/>
${up('M232 166 V84')}${up('M260 166 V80')}${up('M288 166 V84')}${spiral(260, 146)}${plane(186, 126, 8)}
${ragged(90, 66)}${ragged(432, 66)}${down('M90 92 V142')}${down('M432 92 V142')}
${label(90, 162, 'zerrupft: sinkt')}${label(432, 162, 'zerrupft: sinkt')}${label(385, 26, 'prall, unten glatt')}${label(260, 193, 'warmer Boden')}`;

export const cloud: LessonView = { art: ART };
