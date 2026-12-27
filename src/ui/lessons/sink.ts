import { down, label, plane, up } from './art';
import type { LessonView } from './view';
import './sink.css';

/** Eine Rolltreppe, die hochfährt, mit jemandem, der darauf hinuntergeht */
function escalator(): string {
  let steps = 'M34 170';
  for (let i = 0; i < 8; i++) steps += ' h18 v-13';
  const person = '<g class="person" transform="translate(115 84)"><circle cx="0" cy="-27" r="7"/><path d="M0 -20 L-2 -4 M-2 -4 L-13 8 M-2 -4 L7 6 M-1 -16 L-11 -8 M-1 -16 L9 -10"/></g>';
  return `<path class="stairs" d="${steps} h16 v104 H34Z"/>${person}`;
}

const ART = `<path class="land" d="M0 170 H520 V200 H0Z"/>
${escalator()}${up('M108 156 L178 106')}${down('M96 80 L68 100')}
${label(84, 34, 'du gehst hinunter')}${label(112, 190, 'die Treppe fährt hoch')}
<path class="glow" d="M330 170 V10 H470 V170Z"/>
${up('M346 164 V44')}${up('M454 164 V44')}${plane(400, 92, 8)}${down('M400 108 V138')}${up('M400 62 V22')}
${label(282, 128, 'du sinkst')}${label(270, 36, 'du kommst höher')}${label(400, 190, 'die Luft steigt')}`;

export const sink: LessonView = { art: ART };
