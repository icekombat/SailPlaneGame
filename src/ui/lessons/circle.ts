import { FLAT, label, plane, spiral, up } from './art';
import type { LessonView } from './view';

const ART = `${FLAT}${up('M232 166 V46')}${up('M260 166 V40')}${up('M288 166 V46')}${spiral(260, 146)}${plane(260, 76, -8)}${label(400, 110, 'im Kreis nach oben')}`;

export const circle: LessonView = { art: ART };
