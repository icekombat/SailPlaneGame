import { label, plane } from './art';
import type { LessonView } from './view';
import './advanced.css';

const cloud = (x: number, y: number, s: number, kind = 'full') =>
  `<path class="${kind}" transform="translate(${x} ${y}) scale(${s})" d="M-40 0 a18 18 0 0 1 10 -30 a26 26 0 0 1 48 -6 a20 20 0 0 1 24 36Z"/>`;

const ART = `<path class="land" d="M0 170 H520 V200 H0Z"/>
${cloud(230, 60, 1, 'ragged')}${cloud(430, 60, 1, 'ragged')}
${cloud(320, 122, 0.65)}${cloud(470, 122, 0.65)}
${plane(90, 66, 8)}<path class="way" d="M116 72 C190 80 200 126 270 126"/>
${label(228, 22, 'deine Reihe: zerrupft')}${label(395, 150, 'die andere: prall')}`;

export const weg: LessonView = { art: ART };
