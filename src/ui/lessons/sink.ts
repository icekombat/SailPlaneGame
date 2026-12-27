import { FLAT, label, path, plane, up } from './art';
import type { LessonView } from './view';

const ART = `${FLAT}${up('M232 166 V60')}${up('M260 166 V50')}${up('M288 166 V60')}${path('M20 70 L200 104 Q260 92 320 58 L500 92')}${plane(110, 87, 10)}${plane(330, 60, 6)}${label(110, 130, 'du sinkst')}${label(400, 46, 'du steigst mit')}`;

export const sink: LessonView = { art: ART };
