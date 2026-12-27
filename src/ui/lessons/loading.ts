import { label, LAND, path, plane } from './art';
import type { LessonView } from './view';

const ART = `${LAND}${path('M30 40 L470 140')}${plane(180, 74, 12)}${plane(350, 113, 12)}${label(180, 50, 'leicht')}${label(350, 90, 'schwer')}`;

/** Platzhalter, bis die Lektion gebaut ist */
export const loading: LessonView = {
  art: ART,
  workshop: (root, solved) => {
    root.textContent = 'Diese Lektion wird gerade gebaut.';
    solved();
  },
};
