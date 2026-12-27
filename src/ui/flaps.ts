/** Die Stellung der Wölbklappe. Zugleich der Knopf, der sie weiterstellt; F tut dasselbe. */
import './flaps.css';
import type { Game } from '../core/game';
import { touch } from './keys';

const NAMES = ['Schnell', 'Gleiten', 'Kreisen'] as const;

const box = document.createElement('button');
box.id = 'flaps';
box.hidden = true;
box.tabIndex = -1;
box.dataset.press = 'flap';
const title = document.createElement('b');
title.textContent = touch ? 'Wölbklappe' : 'Wölbklappe (F)';
// Oben steht, was man zum Kreisen braucht, so wie die Klappe nach unten geht.
const words = NAMES.map((name) => Object.assign(document.createElement('span'), { textContent: name }));
box.append(title, ...words);
document.getElementById('hud')!.append(box);

let shown: number | null = null;

export function updateFlaps(game: Game): void {
  const { phase, glider } = game.state;
  const on = game.rules.flaps && !!glider.plane?.flaps && (phase === 'flying' || phase === 'circling');
  const flap = on ? (glider.flap ?? 0) : null;
  if (flap === shown) return;
  shown = flap;
  box.hidden = flap === null;
  words.forEach((word, i) => word.classList.toggle('on', i - 1 === flap));
  if (flap !== null) box.setAttribute('aria-label', `Wölbklappe: ${NAMES[flap + 1]}. Weiterstellen`);
}
