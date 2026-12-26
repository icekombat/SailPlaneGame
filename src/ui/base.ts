import './base.css';
import { Airfield } from '../render/base/airfield';
import type { Place } from '../render/base/layout';

const title = document.getElementById('title')!;
const spots = [...title.querySelectorAll<HTMLElement>('[data-place]')];

/** Legt jeden Knopf über seinen Ort im gemalten Bild. */
export function placeSigns(): void {
  if (title.hidden) return;
  const areas = Airfield.areas(innerWidth, innerHeight);
  for (const spot of spots) {
    const { left, top, width, height } = areas[spot.dataset.place as Place];
    Object.assign(spot.style, { left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${height}px` });
    const sign = spot.querySelector<HTMLElement>('.sign')!;
    // Am Rand rückt das Schild so weit herein, dass es ganz zu lesen ist.
    const half = sign.offsetWidth / 2 + 8;
    const middle = left + width / 2;
    sign.style.marginLeft = `${Math.min(Math.max(middle, half), innerWidth - half) - middle}px`;
    // Ebenso am unteren Rand auf sehr flachen Bildschirmen
    sign.style.marginTop = `${Math.min(0, innerHeight - 8 - (top + height + 9 + sign.offsetHeight))}px`;
  }
}

/** Ort unter der Maus oder dem Tastaturfokus */
export function hotPlace(): Place | null {
  const hot = title.querySelector<HTMLElement>('[data-place]:hover') ?? title.querySelector<HTMLElement>('[data-place]:focus-visible');
  return (hot?.dataset.place as Place) ?? null;
}

addEventListener('resize', placeSigns);
