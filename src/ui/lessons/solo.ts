import { landingPlan } from '../../school/landing';
import { cloud, label, LAND, path, plane, spiral, up } from './art';
import { sideView } from './landing';
import type { LessonView, Live } from './view';

/** Die Seitenansicht vom Landen, erst in Platznähe */
const NEAR = 4500;
const live: Live = (root) => {
  const update = sideView(root);
  return (game) => {
    const { x, from } = landingPlan(game);
    root.hidden = from - x > NEAR;
    if (!root.hidden) update(game);
  };
};

/** Der Lehrer bleibt am Platz stehen und winkt. */
const TEACHER = `<g class="teacher"><circle cx="448" cy="134" r="8"/><path d="M448 142 V160 L440 174 M448 160 L456 174 M448 147 L436 158 M448 147 L462 140 L468 124"/><path class="wave" d="M475 114 Q483 121 478 131 M484 108 Q496 120 488 136"/></g>`;
const art = `${LAND}<path class="runway" d="M350 172 H510 V180 H350Z"/>
${cloud(170, 64, 1.1)}${spiral(170, 128)}${up('M122 128 V72')}
${path('M14 100 Q70 118 136 128')}${path('M204 70 Q330 82 392 164')}
${plane(52, 104, 12)}${plane(292, 92, 17)}${TEACHER}
${label(78, 160, '1. Höhe holen')}${label(300, 62, '2. zum Platz')}${label(424, 100, 'Dein Lehrer')}${label(400, 195, '3. landen')}`;

export const solo: LessonView = { art, live };
