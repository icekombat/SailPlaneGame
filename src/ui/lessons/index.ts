import type { LessonId } from '../../school/lessons';
import { ballast } from './ballast';
import { final } from './final';
import { glide } from './glide';
import { landing } from './landing';
import { lift } from './lift';
import { loading } from './loading';
import { speed } from './speed';
import type { LessonView } from './view';

export const VIEWS: Record<LessonId, LessonView> = { ...lift, glide, speed, loading, ballast, landing, final };

const arrow = (id: string) => `<marker id="art-${id}" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="4" markerHeight="4" orient="auto"><path class="${id}-tip" d="M0 0 L10 5 L0 10Z"/></marker>`;

export function drawLesson(svg: Element, id: LessonId): void {
  svg.setAttribute('viewBox', '0 0 520 200');
  // Nur feste Zeichnungen aus diesem Ordner, nichts davon kommt von außen.
  svg.innerHTML = `<defs>${arrow('up')}${arrow('down')}</defs>${VIEWS[id].art}`;
}
