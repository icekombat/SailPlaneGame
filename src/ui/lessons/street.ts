import { cloud, label, LAND, path, plane, up } from './art';
import type { LessonView } from './view';

const ART = `${LAND}${[80, 200, 320, 440].map((x) => cloud(x, 58, 0.95) + up(`M${x} 150 V112`)).join('')}${path('M20 92 H490')}${plane(256, 90, 0)}${label(260, 191, 'geradeaus, ohne zu kreisen')}`;

export const street: LessonView = { art: ART };
