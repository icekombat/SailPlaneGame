import { cloud as drawCloud, down, FLAT, label, plane, spiral, sun, up } from './art';
import type { LessonView } from './view';

const ART = `${sun(60, 34)}${FLAT}${drawCloud(260, 62, 1.1)}${up('M232 166 V76')}${up('M260 166 V72')}${up('M288 166 V76')}${down('M150 82 V148')}${down('M370 82 V148')}${spiral(260, 146)}${plane(100, 118, 8)}${label(260, 191, 'warmer Boden')}`;

export const cloud: LessonView = { art: ART };
