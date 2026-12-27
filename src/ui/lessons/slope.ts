import { down, label, plane, up } from './art';
import type { LessonView } from './view';

const ART = `<path class="land" d="M0 172 H130 Q210 168 270 104 Q310 66 350 70 Q420 84 450 172 H520 V200 H0Z"/>${up('M20 120 H110 Q190 116 246 66')}${up('M20 148 H120 Q200 142 268 84')}${down('M392 66 Q440 90 462 144')}${plane(300, 44, -14)}${label(66, 108, 'Wind')}${label(448, 52, 'dahinter sinkt es')}`;

export const slope: LessonView = { art: ART };
