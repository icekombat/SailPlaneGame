/* Die kleine Karte im Flug: der eigene Weg, das nächste Ziel und wo man gerade ist. */
import './tour-minimap.css';
import { TUNING } from '../config/tuning';
import { load, save } from '../meta/storage';
import { legsBefore, routeOf, START, type StageId } from '../tour/stages';
import { at, drawLand, node } from './germany';

const KEY = 'sailplane.tourmap';

type Spot = readonly [number, number];

export class MiniMap {
  private readonly box = document.createElement('div');
  private readonly button = document.createElement('button');
  private readonly spots: Spot[];
  private readonly flown: Element;
  private readonly goal: Element;
  private readonly me: Element;
  private drawn = '';
  private open = load(KEY) !== false;

  private readonly onKey = (e: KeyboardEvent) => {
    if (e.code === 'KeyK' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) this.toggle();
  };

  constructor(way: readonly StageId[] | undefined) {
    this.spots = [START, ...routeOf(way)].map((s) => at(s.lon, s.lat));
    this.box.id = 'tour-minimap';
    this.button.type = 'button';
    // Ohne Fokus, sonst würde die Leertaste beim Fliegen auch den Knopf drücken.
    this.button.tabIndex = -1;
    this.button.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
    });
    this.button.addEventListener('click', () => this.toggle());

    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    drawLand(svg);
    const line = (kind: string) => node('polyline', { class: kind }, svg);
    line('ahead').setAttribute('points', points(this.spots));
    this.flown = line('flown');
    this.goal = node('circle', { r: '11', class: 'goal' }, svg);
    this.me = node('circle', { r: '9', class: 'me' }, svg);
    const word = document.createElement('span');
    word.textContent = 'Karte';
    this.button.append(svg, word);
    this.box.append(this.button);
    document.getElementById('hud')!.append(this.box);
    addEventListener('keydown', this.onKey);
    this.show();
  }

  private toggle(): void {
    this.open = !this.open;
    save(KEY, this.open);
    this.show();
  }

  private show(): void {
    this.box.classList.toggle('closed', !this.open);
    this.button.setAttribute('aria-expanded', String(this.open));
    this.button.setAttribute('aria-label', this.open ? 'Karte der Reise einklappen (Taste K)' : 'Karte der Reise zeigen (Taste K)');
  }

  /** `legs`: wie viele Abschnitte hinter einem liegen, auch angebrochene. `next`: Nummer des nächsten Ziels */
  update(legs: number, next: number): void {
    if (!this.open) return;
    const last = this.spots.length - 1;
    let slot = 0;
    while (slot < last - 1 && legsBefore(slot + 1) <= legs) slot++;
    const part = Math.min(1, Math.max(0, (legs - legsBefore(slot)) / (legsBefore(slot + 1) - legsBefore(slot))));
    const [a, b] = [this.spots[slot], this.spots[slot + 1]];
    const here: Spot = [a[0] + (b[0] - a[0]) * part, a[1] + (b[1] - a[1]) * part];
    const line = points([...this.spots.slice(0, slot + 1), here]);
    if (line === this.drawn) return;
    this.drawn = line;
    this.flown.setAttribute('points', line);
    const [gx, gy] = this.spots[Math.min(last, next + 1)];
    for (const [el, x, y] of [[this.goal, gx, gy], [this.me, here[0], here[1]]] as const) {
      el.setAttribute('cx', x.toFixed(1));
      el.setAttribute('cy', y.toFixed(1));
    }
  }

  /** Abschnitte aus der Strecke im Flug, ab dem Startplatz gezählt */
  static legsAt(start: number, x: number): number {
    return start + Math.max(0, x) / TUNING.world.airfieldSpacing;
  }

  remove(): void {
    removeEventListener('keydown', this.onKey);
    this.box.remove();
  }
}

const points = (list: readonly Spot[]) => list.map((p) => p.map((v) => v.toFixed(1)).join(',')).join(' ');
