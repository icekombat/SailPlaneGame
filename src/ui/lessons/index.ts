import type { LessonId } from '../../school/lessons';
import { ballast } from './ballast';
import { circle } from './circle';
import { final } from './final';
import { glide } from './glide';
import { landing } from './landing';
import { blue } from './blue';
import { cloud } from './cloud';
import { slope } from './slope';
import { street } from './street';
import { wave } from './wave';
import { weg } from './weg';
import { weite } from './weite';
import { seite } from './seite';
import { klappen } from './klappen';
import { langsam } from './langsam';
import { acker } from './acker';
import { lesen } from './lesen';
import { schauer } from './schauer';
import { loading } from './loading';
import { numbers } from './numbers';
import { sink } from './sink';
import { solo } from './solo';
import { speed } from './speed';
import { steer } from './steer';
import type { LessonView } from './view';

export const VIEWS: Record<LessonId, LessonView> = {
  steer, sink, circle, landing, solo,
  cloud, blue, street, slope, wave,
  glide, speed, final,
  loading, ballast, numbers,
  weg,
  weite,
  seite,
  klappen,
  langsam, acker, lesen, schauer,
};

const arrow = (id: string) => `<marker id="art-${id}" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="4" markerHeight="4" orient="auto"><path class="${id}-tip" d="M0 0 L10 5 L0 10Z"/></marker>`;

export function drawLesson(svg: Element, id: LessonId): void {
  svg.setAttribute('viewBox', '0 0 520 200');
  // Nur feste Zeichnungen aus diesem Ordner, nichts davon kommt von außen.
  svg.innerHTML = `<defs>${arrow('up')}${arrow('down')}</defs>${VIEWS[id].art}`;
}
