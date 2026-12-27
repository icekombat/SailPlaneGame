import { label, plane } from './art';
import type { LessonView } from './view';
import './advanced.css';

const ring = (y: number, extra = '') => `<ellipse class="way" cx="300" cy="${y}" rx="78" ry="30"${extra}/>`;
const core = '<path class="full" transform="translate(300 148) scale(0.55)" d="M-40 0 a18 18 0 0 1 10 -30 a26 26 0 0 1 48 -6 a20 20 0 0 1 24 36Z"/>';

const ART = `<path class="land" d="M0 180 H520 V200 H0Z"/>
${ring(62, ' opacity="0.45"')}${ring(128)}${plane(90, 96, 0)}<path class="way" d="M116 96 H300"/>
${core}
${label(428, 62, 'linksherum: nichts')}${label(428, 132, 'rechtsherum: steigt')}`;

export const seite: LessonView = { art: ART };
