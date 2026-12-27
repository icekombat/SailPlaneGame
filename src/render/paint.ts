import { smoothstep } from '../core/math';
import { hash } from '../core/random';
import type { Palette } from './palette';

type Ctx = CanvasRenderingContext2D;

/** Wie tief die Sonne steht: 0 am Mittag, 1 am Abend */
export const lowSun = (p: Palette) => smoothstep(0.08, 0.36, p.tintAmount);

/** Kantenlänge der gemalten Kacheln */
const TILE = 256;
/** So viele Welt-Meter (quer) und Tiefeneinheiten (längs) deckt ein Bildpunkt der Kachel */
const METRES = 2.6;
const DEEP = 0.55;

export type Texture = 'ground' | 'bloom';

/** Weicher Fleck, der über den Rand hinaus auf der anderen Seite weitergeht */
function spot(ctx: Ctx, x: number, y: number, r: number, squash: number, color: string, alpha: number) {
  for (const dx of [-TILE, 0, TILE]) {
    for (const dy of [-TILE, 0, TILE]) {
      if (x + dx + r < 0 || x + dx - r > TILE || y + dy + r * squash < 0 || y + dy - r * squash > TILE) continue;
      ctx.save();
      ctx.translate(x + dx, y + dy);
      ctx.scale(r, r * squash);
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
      g.addColorStop(0, `rgba(${color},${alpha})`);
      g.addColorStop(1, `rgba(${color},0)`);
      ctx.fillStyle = g;
      ctx.fillRect(-1, -1, 2, 2);
      ctx.restore();
    }
  }
}

/** Kurzer Halm oder Tupfer, ebenfalls nahtlos */
function fleck(ctx: Ctx, x: number, y: number, w: number, h: number, color: string) {
  ctx.fillStyle = color;
  for (const dx of [-TILE, 0]) for (const dy of [-TILE, 0]) ctx.fillRect(x + dx, y + dy, w, h);
}

const PAINTERS: Record<Texture, (ctx: Ctx, r: (n: number, c: number) => number) => void> = {
  // Große Flecken, mal mager und hell, mal satt und dunkel, dazu Halme und Krumen
  ground: (ctx, r) => {
    for (let n = 0; n < 90; n++) spot(ctx, r(n, 1) * TILE, r(n, 2) * TILE, 12 + 34 * r(n, 3), 0.55, r(n, 4) < 0.5 ? '24,48,34' : '255,236,170', 0.1 + 0.13 * r(n, 5));
    // Halme und Krumen
    for (let n = 0; n < 2600; n++) fleck(ctx, r(n, 6) * TILE, r(n, 7) * TILE, 1 + 1.6 * r(n, 8), 2 + 4 * r(n, 9), r(n, 10) < 0.55 ? 'rgba(26,46,28,0.3)' : 'rgba(255,240,184,0.3)');
  },
  // Blühende Heide: Polster in mehreren Violetttönen, dazwischen Sand und Gras
  bloom: (ctx, r) => {
    const tones = ['158,78,150', '186,104,166', '122,62,128', '206,140,188', '92,88,62', '224,200,148'];
    for (let n = 0; n < 190; n++) spot(ctx, r(n, 11) * TILE, r(n, 12) * TILE, 6 + 16 * r(n, 13), 0.6, tones[Math.floor(r(n, 14) ** 1.3 * tones.length)], 0.55);
    for (let n = 0; n < 1900; n++) fleck(ctx, r(n, 15) * TILE, r(n, 16) * TILE, 1.5 + 2 * r(n, 17), 1.5 + 2 * r(n, 18), r(n, 19) < 0.62 ? 'rgba(206,126,196,0.75)' : 'rgba(62,44,66,0.55)');
  },
};

const tiles = new Map<Texture, HTMLCanvasElement>();
const patterns = new WeakMap<Ctx, Map<Texture, CanvasPattern>>();

function patternOf(ctx: Ctx, kind: Texture): CanvasPattern {
  let list = patterns.get(ctx);
  if (!list) patterns.set(ctx, (list = new Map()));
  let pattern = list.get(kind);
  if (!pattern) {
    let tile = tiles.get(kind);
    if (!tile) {
      tile = document.createElement('canvas');
      tile.width = tile.height = TILE;
      PAINTERS[kind](tile.getContext('2d')!, (n, c) => hash(4711, n, c));
      tiles.set(kind, tile);
    }
    pattern = ctx.createPattern(tile, 'repeat')!;
    list.set(kind, pattern);
  }
  return pattern;
}

/**
 * Füllt den laufenden Pfad mit einer gemalten Struktur, die fest auf dem Boden liegt.
 * `x0`, `y0` ist der Bildpunkt von Meter 0 an der Grundhöhe, `slant` der Versatz je Tiefe.
 */
export function grainFill(ctx: Ctx, kind: Texture, x0: number, y0: number, scale: number, ui: number, slant: number, alpha: number): void {
  const pattern = patternOf(ctx, kind);
  const a = scale * METRES;
  const d = ui * DEEP;
  pattern.setTransform({ a, b: 0, c: -slant * d, d, e: x0 % (a * TILE), f: y0 });
  ctx.fillStyle = pattern;
  ctx.globalAlpha = alpha;
  ctx.fill();
  ctx.globalAlpha = 1;
}
