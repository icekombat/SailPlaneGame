/**
 * Wie weit man gerade kreist: eine kleine Zeile im Kreis, am Handy zusätzlich die Wörter auf ▲ und ▼.
 * Nur dort, wo sich der Kreis verstellen lässt.
 */
import './widths.css';
import type { Game } from '../core/game';
import { touch } from './keys';

const NAMES = ['eng', 'normal', 'weit'] as const;

const box = document.createElement('div');
box.id = 'widths';
box.hidden = true;
box.setAttribute('role', 'status');
const words = NAMES.map((name) => Object.assign(document.createElement('span'), { textContent: name }));
const arrow = (sign: string) => Object.assign(document.createElement('kbd'), { textContent: sign, ariaHidden: 'true' });
box.append(...(touch ? words : [arrow('↑'), ...words, arrow('↓')]));
document.getElementById('hud')!.append(box);

const BUTTONS = [
  { el: document.querySelector<HTMLElement>("#touch [data-hold='up']")!, sign: '▲', word: 'eng', label: 'Nase hoch', circling: 'Kreis enger' },
  { el: document.querySelector<HTMLElement>("#touch [data-hold='down']")!, sign: '▼', word: 'weit', label: 'Nase runter', circling: 'Kreis weiter' },
];

let shown: number | null = null;

export function updateWidths(game: Game): void {
  const { phase, circle } = game.state;
  const width = game.rules.widths && phase === 'circling' ? (circle!.width ?? 0) : null;
  if (width === shown) return;
  shown = width;
  box.hidden = width === null;
  words.forEach((word, i) => word.classList.toggle('on', i - 1 === width));
  for (const { el, sign, word, label, circling } of BUTTONS) {
    el.setAttribute('aria-label', width === null ? label : circling);
    el.replaceChildren(sign, ...(width === null ? [] : [Object.assign(document.createElement('small'), { textContent: word })]));
  }
}
