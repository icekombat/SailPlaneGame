import { label, LAND, path, plane } from './art';
import type { LessonView } from './view';

const ring = (x: number, y: number) => `<ellipse cx="${x}" cy="${y}" rx="8" ry="22" fill="none" stroke="#ffd36b" stroke-width="5"/>`;
const ART = `${LAND}${path('M20 46 H90 Q150 50 200 104 Q240 146 290 120 Q350 66 410 62 H500')}${ring(214, 118)}${ring(372, 70)}${plane(150, 66, 34)}${plane(318, 98, -30)}${label(120, 118, 'Nase runter')}${label(120, 136, 'schneller')}${label(400, 112, 'Nase hoch')}${label(400, 130, 'langsamer')}`;

export const steer: LessonView = { art: ART };
