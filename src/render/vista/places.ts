import type { Pane } from './pane';

/** Wie Häuser und Kirchen einer Gegend aussehen */
export interface Style {
  walls: readonly string[];
  roofs: readonly string[];
  church: 'spire' | 'onion' | 'brick' | 'saddle';
}

export const STYLES = {
  north: { walls: ['#b2614a', '#a5553f', '#c07a5c'], roofs: ['#8c4434', '#8f7d60', '#6f4a3c'], church: 'brick' },
  middle: { walls: ['#f0e8d8', '#e4d6bf', '#d9cdb8'], roofs: ['#a04a36', '#8b4236', '#7a4a3c'], church: 'spire' },
  south: { walls: ['#f4eee0', '#ecdcc2', '#e6e0d2'], roofs: ['#b05a40', '#9a4b38', '#8a5644'], church: 'saddle' },
  // Thüringer Wald: Wände und Dächer mit Schiefer verkleidet
  slate: { walls: ['#f0ebdf', '#6f7a86', '#e2ddd0'], roofs: ['#3f4a58', '#4a5563', '#353e4a'], church: 'spire' },
  // Küste: Backstein unter Reet
  reet: { walls: ['#b2614a', '#a5553f', '#f0e8d8'], roofs: ['#8f7d55', '#7b6c4a', '#9a8a60'], church: 'brick' },
  alpine: { walls: ['#f6f1e6', '#8a603f', '#efe4d0'], roofs: ['#6b4c3b', '#7c5a45', '#5b4438'], church: 'onion' },
} as const satisfies Record<string, Style>;

/** Ein Haus: helle Giebelseite, dunkles und helles Dach */
export function house(t: Pane, style: Style, id: number, x: number, y: number, u: number): void {
  const w = u * (1.1 + 0.6 * t.rand(id, 24));
  const h = u * 0.62;
  const pick = <T>(list: readonly T[], channel: number) => list[Math.floor(t.rand(id, channel) * list.length)];
  t.box(t.tone(pick(style.walls, 25)), x - w / 2, y - h, w, h);
  t.box(t.tone('#4d5a72', 0.32), x - w / 2, y - h, w * 0.28, h);
  const roof = pick(style.roofs, 26);
  t.poly(t.tone(roof), [[x - w * 0.6, y - h * 0.94], [x - w * 0.34, y - h * 1.85], [x + w * 0.34, y - h * 1.85], [x + w * 0.6, y - h * 0.94]]);
  t.poly(t.tone('#ffd9b0', 0.22), [[x + w * 0.05, y - h * 0.94], [x + w * 0.05, y - h * 1.85], [x + w * 0.34, y - h * 1.85], [x + w * 0.6, y - h * 0.94]]);
  lamp(t, id, x + w * 0.12, y - h * 0.62, u * 0.2);
}

/** Abends gehen in der Ferne die Lichter an. */
function lamp(t: Pane, id: number, x: number, y: number, size: number): void {
  const on = t.p.tintAmount > 0.34 + 0.26 * t.rand(id, 27);
  if (on) t.box('rgba(255,218,136,0.95)', x, y, size, size * 1.1);
}

export function church(t: Pane, style: Style, x: number, y: number, u: number): void {
  const brick = style.church === 'brick';
  const wall = t.tone(brick ? '#a8553f' : '#f3ede0');
  const shade = t.tone('#4d5a72', 0.32);
  const roof = t.tone(brick ? '#7c4032' : '#9a4b38');
  // Langhaus
  t.box(wall, x, y - u * 1.1, u * 2.4, u * 1.1);
  t.poly(roof, [[x, y - u * 1.05], [x + u * 0.25, y - u * 1.95], [x + u * 2.3, y - u * 1.95], [x + u * 2.55, y - u * 1.05]]);
  // Turm
  const w = u * 0.85;
  const h = u * (style.church === 'saddle' ? 2.7 : 2.5);
  t.box(wall, x - w * 0.8, y - h, w, h);
  t.box(shade, x - w * 0.8, y - h, w * 0.35, h);
  const m = x - w * 0.3;
  if (style.church === 'onion') {
    const c = t.tone('#4f7d6e');
    t.ctx.fillStyle = c;
    t.ctx.beginPath();
    t.ctx.ellipse(m, y - h - u * 0.32, u * 0.52, u * 0.42, 0, 0, Math.PI * 2);
    t.ctx.fill();
    t.poly(c, [[m - u * 0.16, y - h - u * 0.6], [m, y - h - u * 1.6], [m + u * 0.16, y - h - u * 0.6]]);
  } else if (style.church === 'saddle') t.poly(roof, [[m - w * 0.6, y - h], [m, y - h - u * 0.8], [m + w * 0.6, y - h]]);
  else {
    const c = t.tone(brick ? '#5b8478' : '#5a6672');
    t.poly(c, [[m - w * 0.56, y - h], [m, y - h - u * 2.3], [m + w * 0.56, y - h]]);
  }
}

/** Dorf aus zwei Häuserreihen um eine Kirche */
export function village(t: Pane, style: Style, id: number, x: number, y: (x: number) => number, u: number, count = 9): void {
  for (let row = 0; row < 2; row++) {
    for (let k = 0; k < count - row * 2; k++) {
      const hx = x + (k - (count - row * 2 - 1) / 2 + (t.rand(id * 64 + row * 16 + k, 28) - 0.5) * 0.7) * u * 1.75;
      house(t, style, id * 64 + row * 16 + k, hx, y(hx) + row * u * 0.8, u);
    }
    if (!row) church(t, style, x, y(x) + u * 0.2, u);
  }
}

/** Burg auf einer Kuppe */
export function castle(t: Pane, x: number, y: number, u: number): void {
  const stone = t.tone('#d8cbb0');
  const roof = t.tone('#5d6b78');
  t.box(stone, x - u * 2.2, y - u, u * 4.4, u * 1.4);
  for (let k = 0; k < 9; k++) t.box(stone, x - u * 2.2 + k * u * 0.52, y - u * 1.18, u * 0.28, u * 0.2);
  for (const [dx, w, h] of [[-1.8, 0.7, 2.2], [-0.6, 1.1, 1.9], [0.5, 0.6, 3.1], [1.6, 0.8, 2.3]] as const) {
    t.box(stone, x + dx * u - (w * u) / 2, y - h * u, w * u, h * u);
    t.box(t.tone('#4d5a72', 0.3), x + dx * u - (w * u) / 2, y - h * u, w * u * 0.35, h * u);
    t.poly(roof, [[x + (dx - w * 0.6) * u, y - h * u], [x + dx * u, y - (h + w * 1.5) * u], [x + (dx + w * 0.6) * u, y - h * u]]);
  }
}

export function lighthouse(t: Pane, x: number, y: number, u: number): void {
  const at = (v: number) => u * (0.62 - 0.22 * v);
  for (let k = 0; k < 5; k++) {
    const [a, b] = [k / 5, (k + 1) / 5];
    t.poly(t.tone(k % 2 ? '#f7f5ef' : '#c8412f', 1, -0.12), [[x - at(a), y - a * u * 5], [x - at(b), y - b * u * 5], [x + at(b), y - b * u * 5], [x + at(a), y - a * u * 5]]);
  }
  t.box(t.tone('#39434c'), x - u * 0.55, y - u * 5.2, u * 1.1, u * 0.22);
  t.box(t.p.tintAmount > 0.3 ? 'rgba(255,232,160,1)' : t.tone('#dfe9ec'), x - u * 0.3, y - u * 5.9, u * 0.6, u * 0.7);
  t.poly(t.tone('#c8412f'), [[x - u * 0.45, y - u * 5.9], [x, y - u * 6.5], [x + u * 0.45, y - u * 5.9]]);
}
