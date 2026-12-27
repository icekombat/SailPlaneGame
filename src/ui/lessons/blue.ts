import { bird, label, LAND, plane, sun, up } from './art';
import type { LessonView } from './view';
import './blue.css';

/** Flimmern: die Luft zittert über allem, was heiß ist. */
const shimmer = (x: number) => `<path class="shimmer" d="M${x} 160 q-9 -10 0 -20 t0 -20 t0 -20"/>`;

// Der Vergleich aus dem Alltag: Die Straße flimmert, der Rasen daneben ist kühl. Die Antwort im Flug verrät das nicht.
const ART = `${sun(48, 34)}${LAND}<path class="road" d="M170 172 H372 L392 200 H150Z"/><path class="stripe" d="M180 186 H362"/>
${shimmer(224)}${shimmer(318)}${up('M271 162 V72')}
${bird(246, 40)}${bird(280, 24)}${bird(304, 48)}<ellipse class="loop" cx="272" cy="40" rx="62" ry="24"/>
${plane(108, 100, 6)}
${label(80, 193, 'Wiese: kühl')}${label(440, 193, 'Asphalt: heiß')}${label(420, 46, 'keine Wolke,')}${label(420, 64, 'aber Vögel')}`;

export const blue: LessonView = { art: ART };
