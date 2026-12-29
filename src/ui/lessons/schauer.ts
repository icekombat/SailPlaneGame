import { down, label, LAND, path, plane, spiral, up } from './art';
import './schauer.css';
import type { LessonView } from './view';

const storm = '<path class="storm" d="M262 62 Q240 46 266 34 Q268 6 304 14 Q330 -4 362 14 Q400 6 408 34 Q438 44 418 62Z"/>';
const rain = [0, 1, 2, 3, 4, 5, 6].map((n) => `<path class="drops" d="M${286 + n * 20} 70 l-10 30 M${280 + n * 20} 116 l-10 30"/>`).join('');
const ART = `${LAND}${storm}${rain}${spiral(196, 138)}${up('M236 148 Q248 118 252 82')}${plane(130, 70, 6)}${path('M152 66 Q300 74 484 140')}`
  + `${down('M330 80 L330 126')}${label(154, 34, 'hier steigt es')}${label(455, 92, 'hier sinkt es')}`;

export const schauer: LessonView = { art: ART };
