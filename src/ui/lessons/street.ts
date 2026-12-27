import { cloud, label, LAND, path, plane, up } from './art';
import './street.css';
import type { LessonView } from './view';

const clouds = [90, 205, 320, 435].map((x) => cloud(x, 58, 0.9) + up(`M${x + 8} 122 V84`)).join('');
/** Die Schnur, an der die Wolken hängen */
const thread = '<path class="thread" d="M20 49 H500"/>';
/** Rollband wie am Flughafen: Man steht und kommt trotzdem voran. */
const belt = '<rect class="belt" x="40" y="166" width="200" height="14" rx="7"/>'
  + [52, 94, 136, 178, 228].map((x) => `<circle class="wheel" cx="${x}" cy="173" r="4"/>`).join('')
  + '<g class="person"><circle cx="122" cy="135" r="7"/><path d="M122 142 V154 M122 154 L115 166 M122 154 L129 166 M122 147 L136 151"/><rect x="136" y="148" width="13" height="11" rx="2"/></g>';
const ART = `${LAND}${thread}${clouds}${path('M30 118 L240 112 L480 98')}${plane(262, 110, -3)}${belt}${label(390, 157, 'geradeaus, ohne zu kreisen')}${label(140, 195, 'wie auf dem Rollband')}`;

export const street: LessonView = { art: ART };
