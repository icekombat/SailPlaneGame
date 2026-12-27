import { label, LAND, path, plane, spiral } from './art';
import type { LessonView } from './view';

const ART = `${LAND}<path class="crop" d="M330 172 H500 L512 186 H316Z"/>${path('M30 128 L130 144')}${spiral(170, 142)}${path('M210 78 Q320 96 400 166')}${plane(320, 108, 22)}${label(416, 191, 'Platz')}`;

export const solo: LessonView = { art: ART };
