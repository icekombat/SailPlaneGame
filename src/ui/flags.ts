/** Wo die Fähnchen und ihre Namen auf der Karte stehen. Reine Rechnung, ohne Bild. */
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Point {
  x: number;
  y: number;
}

/** So weit reicht Deutschland, in Grad */
const LAND = { west: 5.9, east: 15.05, south: 47.25, north: 54.95 };

/** Grad auf das Blatt. Die Karte darf sich ein wenig strecken, damit sie es besser füllt. */
export function projection(paper: Box): (lon: number, lat: number) => [number, number] {
  const pad = Math.min(paper.w, paper.h) * 0.05;
  const [wide, high] = [LAND.east - LAND.west, LAND.north - LAND.south];
  const fitX = (paper.w - 2 * pad) / wide;
  const fitY = (paper.h - 2 * pad) / high;
  // Echt wäre 0,63 zu 1.
  const ky = Math.min(fitY, (fitX / 0.63) * 1.08);
  const kx = Math.min(fitX, ky * 0.8);
  const left = paper.x + (paper.w - wide * kx) / 2;
  const top = paper.y + (paper.h - high * ky) / 2;
  return (lon, lat) => [left + (lon - LAND.west) * kx, top + (LAND.north - lat) * ky];
}

/** Kantenlänge der Fläche, die ein Fähnchen zum Antippen bekommt */
export const flagSize = (paper: Box) => Math.round(Math.min(52, Math.max(34, Math.min(paper.w, paper.h) / 11)));

/** Schiebt zu dichte Fähnchen auseinander, bis sich keine zwei Flächen mehr berühren. */
export function spreadFlags(spots: readonly Point[], size: number, within: Box): Point[] {
  const half = size / 2;
  const clamp = (v: number, low: number, high: number) => Math.min(high, Math.max(low, v));
  const flags = spots.map((p) => ({ ...p }));
  for (let round = 0; round < 80; round++) {
    let moved = false;
    for (let i = 0; i < flags.length; i++) {
      for (let j = i + 1; j < flags.length; j++) {
        const a = flags[i];
        const b = flags[j];
        const [dx, dy] = [b.x - a.x, b.y - a.y];
        const gap = size + 1 - Math.max(Math.abs(dx), Math.abs(dy));
        if (gap <= 0) continue;
        moved = true;
        if (Math.abs(dx) >= Math.abs(dy)) {
          const step = ((dx < 0 ? -1 : 1) * gap) / 2;
          a.x -= step;
          b.x += step;
        } else {
          const step = ((dy < 0 ? -1 : 1) * gap) / 2;
          a.y -= step;
          b.y += step;
        }
      }
    }
    for (const f of flags) {
      f.x = clamp(f.x, within.x + half, within.x + within.w - half);
      f.y = clamp(f.y, within.y + half, within.y + within.h - half);
    }
    if (!moved) break;
  }
  return flags;
}

export const overlaps = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

export const flagBox = (p: Point, size: number): Box => ({ x: p.x - size / 2, y: p.y - size / 2, w: size, h: size });

/** Das gewählte Fähnchen ist größer, sein Tuch weht über die Fläche hinaus. */
export const chosenBox = (p: Point, size: number): Box => ({ x: p.x - size * 0.6, y: p.y - size * 0.95, w: size * 1.55, h: size * 1.45 });

export type Side = 'below' | 'right' | 'left' | 'above' | 'belowRight' | 'belowLeft' | 'aboveRight' | 'aboveLeft';

const SIDES: readonly Side[] = ['below', 'right', 'left', 'above', 'belowRight', 'belowLeft', 'aboveRight', 'aboveLeft'];

export function nameBox(p: Point, size: number, side: Side, w: number, h: number): Box {
  const half = size / 2;
  // Unten steht der Name dicht am Fuß, die Seiten liegen auf halber Höhe des Tuchs.
  if (side === 'right' || side === 'left') return { x: side === 'right' ? p.x + half - 3 : p.x - half - w + 3, y: p.y - h / 2, w, h };
  const y = side.startsWith('below') ? p.y + half - 5 : p.y - half - h + 2;
  // Schräg versetzt beginnt oder endet der Name am Fähnchen.
  const x = side.endsWith('Right') ? p.x - half / 2 : side.endsWith('Left') ? p.x + half / 2 - w : p.x - w / 2;
  return { x, y, w, h };
}

/**
 * Sucht jedem Namen einen freien Platz. Das gewählte Fähnchen kommt zuerst und behält seinen Namen
 * immer, die anderen zeigen ihn nur, wenn er nichts verdeckt. Wer leer ausgeht, darf es im nächsten
 * Versuch zuerst probieren, denn oft kann ein Nachbar ausweichen. Es zählt der Versuch mit den meisten Namen.
 */
export function placeNames(flags: readonly Point[], names: ReadonlyArray<{ w: number; h: number }>, size: number, chosen: number, within: Box): Array<Side | null> {
  let order = [chosen, ...flags.map((_, i) => i).filter((i) => i !== chosen)];
  let best: Array<Side | null> = [];
  for (let round = 0; round < 24; round++) {
    const sides = placeInOrder(flags, names, size, order, within);
    if (sides.filter(Boolean).length > best.filter(Boolean).length) best = sides;
    const missing = order.filter((i) => i !== chosen && !sides[i]);
    if (!missing.length) break;
    order = [chosen, ...missing, ...order.filter((i) => i !== chosen && !missing.includes(i))];
  }
  return best;
}

function placeInOrder(flags: readonly Point[], names: ReadonlyArray<{ w: number; h: number }>, size: number, order: readonly number[], within: Box): Array<Side | null> {
  const [chosen] = order;
  const sides: Array<Side | null> = flags.map(() => null);
  const taken: Box[] = flags.map((p, i) => (i === chosen ? chosenBox(p, size) : flagBox(p, size)));
  for (const i of order) {
    const { w, h } = names[i];
    const fits = (side: Side) => {
      const box = nameBox(flags[i], size, side, w, h);
      const inside = box.x >= within.x && box.y >= within.y && box.x + box.w <= within.x + within.w && box.y + box.h <= within.y + within.h;
      return inside && !taken.some((t, at) => at !== i && overlaps(t, box));
    };
    const side = SIDES.find(fits) ?? (i === chosen ? 'below' : null);
    sides[i] = side;
    if (side) taken.push(nameBox(flags[i], size, side, w, h));
  }
  return sides;
}
