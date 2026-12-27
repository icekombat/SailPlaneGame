import { label } from './art';
import type { LessonView } from './view';
import './advanced.css';

const cloud = (x: number, y: number, sx: number) =>
  `<path class="full" transform="translate(${x} ${y}) scale(${sx} 0.8)" d="M-40 0 a18 18 0 0 1 10 -30 a26 26 0 0 1 48 -6 a20 20 0 0 1 24 36Z"/>`;

const ring = (x: number, rx: number) => `<ellipse class="way" cx="${x}" cy="112" rx="${rx}" ry="${rx * 0.34}"/>`;

const ART = `<path class="land" d="M0 170 H520 V200 H0Z"/>
${cloud(130, 62, 0.6)}${cloud(380, 62, 1.7)}
${ring(130, 30)}${ring(380, 82)}
${label(130, 160, 'kräftig: eng')}${label(380, 160, 'sanft: weit')}`;

export const weite: LessonView = { art: ART };
