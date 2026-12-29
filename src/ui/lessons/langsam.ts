import { buffet } from '../../flight/stall';
import { NOTICE, TIMES, triesOf } from '../../school/langsam';
import { aloneSince } from '../../school/lesson';
import { down, label, LAND, path, plane } from './art';
import './langsam.css';
import type { LessonView, Live } from './view';

const ART = `${LAND}${plane(100, 70)}${label(100, 108, 'ruhig')}
  ${plane(265, 70, -18)}${path('M222 46 l8 8 l-8 8 l8 8 M306 36 l8 8 l-8 8 l8 8')}${label(265, 116, 'zu langsam: es schüttelt')}
  ${plane(428, 74, 28)}${down('M462 96 V150')}${label(410, 160, 'Nase fällt')}`;

/** Zeigt das Schütteln auch ohne Ton, und allein, wie oft es schon geklappt hat. */
const live: Live = (root) => {
  root.innerHTML = `<div class="slow-live"><b></b><p>${'<i></i>'.repeat(TIMES)}</p></div>`;
  const box = root.firstElementChild as HTMLElement;
  const text = box.querySelector('b')!;
  const dots = [...box.querySelectorAll('i')];
  return (game) => {
    const g = game.state.glider;
    const state = g.stall > 0 ? 'stall' : buffet(g) >= NOTICE ? 'shake' : 'calm';
    if (box.dataset.state !== state) {
      box.dataset.state = state;
      text.textContent = state === 'stall' ? 'Die Nase fällt' : state === 'shake' ? 'Es schüttelt!' : 'Fliegt ruhig';
    }
    box.querySelector('p')!.hidden = aloneSince(game) === null;
    const { count } = triesOf(game);
    dots.forEach((dot, i) => dot.classList.toggle('done', i < count));
  };
};

export const langsam: LessonView = { art: ART, live };
