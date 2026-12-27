import { bird, down, FLAT, label, plane, spiral, sun, up } from './art';
import type { LessonView } from './view';

const ART = `${sun(60, 34)}${FLAT}${up('M232 166 V52')}${up('M260 166 V46')}${up('M288 166 V52')}${down('M150 82 V148')}${down('M370 82 V148')}${bird(238, 34)}${bird(270, 24)}${bird(296, 40)}${spiral(260, 146)}${plane(100, 118, 8)}${label(260, 191, 'warmer Boden')}${label(420, 36, 'keine Wolke, aber Bussarde')}`;

export const blue: LessonView = { art: ART };
