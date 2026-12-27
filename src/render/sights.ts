import type { SightId } from '../config/sights';
import type { World } from '../world/world';
import { sightsBetween } from '../world/sights';
import type { Camera } from './camera';
import { blob, shape, type Painter } from './decor';
import { lit, type Palette } from './palette';

type Ctx = CanvasRenderingContext2D;
type Color = (hex: string) => string;

/** Alle Wahrzeichen stehen auf dem Ursprung und sind eine Einheit hoch. Das Licht kommt von rechts. */

/** Flacher Schatten, auch unter breiten Bauten */
function footShadow(ctx: Ctx, half: number) {
  ctx.fillStyle = 'rgba(16,30,30,0.22)';
  ctx.beginPath();
  ctx.ellipse(-half * 0.12, 0, half * 1.15, 0.045, 0, 0, Math.PI * 2);
  ctx.fill();
}

/** Mauer mit schattiger linker Seite */
function wall(ctx: Ctx, c: Color, x: number, half: number, y0: number, y1: number, light: string, dark: string, share = 0.36) {
  shape(ctx, c(light), [[x - half, y0], [x + half, y0], [x + half, y1], [x - half, y1]]);
  shape(ctx, c(dark), [[x - half, y0], [x - half + 2 * half * share, y0], [x - half + 2 * half * share, y1], [x - half, y1]]);
}

/** Dach vom Spitzhelm (`top` = 0) bis zum breiten Walmdach */
function roof(ctx: Ctx, c: Color, x: number, half: number, y: number, h: number, light: string, dark: string, top = 0) {
  shape(ctx, c(light), [[x - half, y], [x + half, y], [x + top, y + h], [x - top, y + h]]);
  shape(ctx, c(dark), [[x - half, y], [x - half * 0.25, y], [x - top * 0.6, y + h], [x - top, y + h]]);
}

function windows(ctx: Ctx, c: Color, from: number, to: number, y: number, count: number, w: number, h: number, color = '#4d4a4c') {
  ctx.fillStyle = c(color);
  for (let n = 0; n < count; n++) ctx.fillRect(from + ((to - from) * n) / Math.max(1, count - 1) - w / 2, -y - h, w, h);
}

function tower(ctx: Ctx, c: Color, x: number, half: number, y1: number, h: number, w: readonly [string, string], r: readonly [string, string], y0 = 0) {
  wall(ctx, c, x, half, y0, y1, w[0], w[1]);
  roof(ctx, c, x, half * 1.25, y1, h, r[0], r[1]);
}

/** Runde Kuppel, bei `squash` < 1 flacher */
function dome(ctx: Ctx, c: Color, x: number, y: number, r: number, light: string, dark: string, squash = 1) {
  const half = (fill: string, radius: number, dx: number) => {
    ctx.fillStyle = c(fill);
    ctx.beginPath();
    ctx.ellipse(x + dx, -y, radius, radius * squash, 0, Math.PI, 0);
    ctx.fill();
  };
  half(dark, r, 0);
  half(light, r * 0.76, r * 0.22);
}

function line(ctx: Ctx, color: string, width: number, points: ReadonlyArray<readonly [number, number, number, number]>) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  for (const [x0, y0, x1, y1] of points) {
    ctx.moveTo(x0, -y0);
    ctx.lineTo(x1, -y1);
  }
  ctx.stroke();
}

/** Felspfeiler aus Sandstein */
function pillar(ctx: Ctx, c: Color, x: number, half: number, h: number, light = '#cdb084', dark = '#8d7a62') {
  shape(ctx, c(light), [[x - half * 1.15, -0.02], [x + half * 1.2, -0.02], [x + half * 0.95, h * 0.55], [x + half, h * 0.9], [x + half * 0.5, h], [x - half * 0.6, h * 0.97], [x - half, h * 0.8], [x - half * 0.85, h * 0.4]]);
  shape(ctx, c(dark), [[x - half * 1.15, -0.02], [x - half * 0.3, -0.02], [x - half * 0.1, h * 0.5], [x - half * 0.35, h * 0.97], [x - half * 0.6, h * 0.97], [x - half, h * 0.8], [x - half * 0.85, h * 0.4]]);
  line(ctx, c(dark), 0.008, [[x - half * 0.2, h * 0.72, x + half * 0.95, h * 0.7], [x - half * 0.1, h * 0.42, x + half * 0.95, h * 0.45]]);
}

const WHITE = ['#f6f1e4', '#c9c5bd'] as const;
const SAND = ['#e3d3ae', '#b3a383'] as const;
const BRICK = ['#b9604a', '#8a4436'] as const;
const SLATE = ['#6a7a8c', '#495768'] as const;
const TILE = ['#c0624a', '#8f4334'] as const;
const COPPER = ['#86b8a2', '#5b8d7b'] as const;

const PAINTERS: Record<SightId, Painter> = {
  sanssouci(ctx, c) {
    // Sechs Terrassen Weinberg mit Treppe, oben das gelbe Schloss
    for (let n = 0; n < 6; n++) {
      const half = 1.15 - n * 0.045;
      const y = n * 0.075;
      wall(ctx, c, 0, half, y, y + 0.05, '#7d9a58', '#5f7c48', 0.12);
      wall(ctx, c, 0, half, y + 0.05, y + 0.075, '#e6dcc0', '#bdb398', 0.12);
    }
    shape(ctx, c('#f1ead8'), [[-0.16, 0], [0.16, 0], [0.1, 0.45], [-0.1, 0.45]]);
    line(ctx, c('#c9bfa6'), 0.008, [0.08, 0.16, 0.24, 0.32, 0.4].map((y) => [-0.14 + y * 0.1, y, 0.14 - y * 0.1, y] as const));
    wall(ctx, c, 0, 0.8, 0.45, 0.68, '#f0cf72', '#c9a653', 0.1);
    wall(ctx, c, 0, 0.82, 0.68, 0.71, '#fbf5e4', '#cfc8b6', 0.1);
    windows(ctx, c, -0.72, -0.24, 0.48, 7, 0.04, 0.15, '#6f7f8b');
    windows(ctx, c, 0.24, 0.72, 0.48, 7, 0.04, 0.15, '#6f7f8b');
    wall(ctx, c, 0, 0.18, 0.45, 0.74, '#f5d880', '#cfae5b', 0.2);
    windows(ctx, c, -0.1, 0.1, 0.48, 3, 0.05, 0.18, '#6f7f8b');
    dome(ctx, c, 0, 0.74, 0.18, ...COPPER, 0.95);
    line(ctx, c('#e8c25a'), 0.014, [[0, 0.9, 0, 1]]);
  },
  rabenstein(ctx, c) {
    shape(ctx, c('#5d8048'), [[-0.85, -0.03], [0.85, -0.03], [0.5, 0.2], [-0.5, 0.2]]);
    blob(ctx, c('#3f6b3c'), [[-0.62, 0.08, 0.1], [0.62, 0.07, 0.1], [-0.42, 0.16, 0.07], [0.45, 0.16, 0.07]]);
    // Ringmauer und Wohnhaus aus Feldstein, dahinter der runde Bergfried
    wall(ctx, c, -0.14, 0.13, 0.2, 0.84, '#b9ad99', '#8b8272');
    wall(ctx, c, -0.14, 0.145, 0.8, 0.86, '#c9bda8', '#978d7c');
    roof(ctx, c, -0.14, 0.12, 0.86, 0.14, ...TILE);
    windows(ctx, c, -0.11, -0.11, 0.5, 1, 0.03, 0.07);
    wall(ctx, c, 0.2, 0.24, 0.2, 0.42, '#cbbfa9', '#988d7b');
    roof(ctx, c, 0.2, 0.27, 0.42, 0.17, ...TILE, 0.2);
    windows(ctx, c, 0.08, 0.38, 0.28, 4, 0.035, 0.06);
    wall(ctx, c, 0, 0.5, 0.12, 0.27, '#a89c88', '#7d7363', 0.2);
    shape(ctx, c('#4a4038'), [[0.02, 0.12], [0.12, 0.12], [0.12, 0.2], [0.07, 0.24], [0.02, 0.2]]);
  },
  tropen(ctx, c) {
    footShadow(ctx, 1.05);
    // Riesige Halle mit runden Enden, in der Mitte lichtdurchlässige Bahnen
    const hull = (fill: string, half: number, h: number, dx = 0) => {
      ctx.fillStyle = c(fill);
      ctx.beginPath();
      ctx.moveTo(dx - half, 0);
      ctx.bezierCurveTo(dx - half, -h * 0.8, dx - half * 0.72, -h, dx - half * 0.45, -h);
      ctx.lineTo(dx + half * 0.45, -h);
      ctx.bezierCurveTo(dx + half * 0.72, -h, dx + half, -h * 0.8, dx + half, 0);
      ctx.fill();
    };
    hull('#98a6b0', 1.15, 0.62);
    hull('#d3dce1', 1.04, 0.59, 0.09);
    for (const x of [-0.42, -0.14, 0.14, 0.42]) wall(ctx, c, x, 0.09, 0, 0.6, '#b8e0e6', '#8fbcc6', 0.3);
    line(ctx, c('#7d8c96'), 0.016, [-0.56, -0.28, 0, 0.28, 0.56].map((x) => [x, 0, x, 0.615] as const));
    line(ctx, c('#7d8c96'), 0.01, [[-0.95, 0.32, -0.56, 0.6], [0.95, 0.32, 0.56, 0.6], [-1.08, 0.12, -0.56, 0.3], [1.08, 0.12, 0.56, 0.3]]);
    for (const x of [-1.2, 1.18]) blob(ctx, c('#3f6b3c'), [[x, 0.05, 0.08], [x + 0.06, 0.03, 0.06]]);
  },
  brocken(ctx, c) {
    footShadow(ctx, 0.6);
    // Brockenhaus mit Kuppel, daneben der rot-weiße Sender
    wall(ctx, c, -0.34, 0.2, 0, 0.26, '#e6e2d8', '#aeaba3');
    dome(ctx, c, -0.34, 0.26, 0.13, '#f4f4f0', '#bfc3c4');
    windows(ctx, c, -0.48, -0.2, 0.08, 5, 0.03, 0.07);
    wall(ctx, c, 0.42, 0.16, 0, 0.34, '#d9d4c8', '#a19d94');
    windows(ctx, c, 0.34, 0.52, 0.08, 3, 0.03, 0.05);
    windows(ctx, c, 0.34, 0.52, 0.2, 3, 0.03, 0.05);
    wall(ctx, c, 0.05, 0.12, 0, 0.16, '#d9d4c8', '#a19d94');
    for (let n = 0; n < 8; n++) wall(ctx, c, 0.05, 0.034 - n * 0.003, 0.16 + n * 0.095, 0.255 + n * 0.095, n % 2 ? '#f6f1e6' : '#c33f38', n % 2 ? '#c4c1b9' : '#8f2f2a');
    line(ctx, c('#6f7a82'), 0.012, [[0.05, 0.9, 0.05, 1]]);
    for (const [x, r] of [[-0.62, 0.05], [0.68, 0.06], [-0.08, 0.035]] as const) blob(ctx, c('#9b9a8f'), [[x, 0.02, r]]);
  },
  wernigerode(ctx, c) {
    footShadow(ctx, 0.5);
    wall(ctx, c, 0, 0.36, 0, 0.18, '#e3d3ae', '#b3a383', 0.18);
    wall(ctx, c, 0, 0.38, 0.18, 0.5, '#e8a64c', '#bd8238', 0.18);
    const beam = c('#5a3524');
    line(ctx, beam, 0.014, [[-0.38, 0.19, 0.38, 0.19], [-0.38, 0.34, 0.38, 0.34], [-0.38, 0.49, 0.38, 0.49], ...[-0.37, -0.25, -0.12, 0, 0.12, 0.25, 0.37].map((x) => [x, 0.18, x, 0.5] as const)]);
    windows(ctx, c, -0.31, 0.31, 0.22, 6, 0.055, 0.08, '#5b6b78');
    windows(ctx, c, -0.31, 0.31, 0.37, 6, 0.055, 0.08, '#5b6b78');
    roof(ctx, c, 0, 0.42, 0.5, 0.24, '#8a4a38', '#65342a', 0.2);
    // Die beiden Erker mit ihren spitzen Helmen
    for (const x of [-0.24, 0.24]) {
      wall(ctx, c, x, 0.075, 0.1, 0.6, '#eeb35c', '#bd8238');
      line(ctx, beam, 0.012, [[x - 0.075, 0.2, x + 0.075, 0.2], [x - 0.075, 0.36, x + 0.075, 0.36], [x - 0.075, 0.52, x + 0.075, 0.52], [x, 0.1, x, 0.6]]);
      roof(ctx, c, x, 0.095, 0.6, 0.36, ...SLATE);
    }
    roof(ctx, c, 0, 0.05, 0.74, 0.16, ...SLATE);
    shape(ctx, c('#efe6cf'), [[-0.09, 0], [0.09, 0], [0.05, 0.18], [-0.05, 0.18]]);
  },
  stabkirche(ctx, c) {
    footShadow(ctx, 0.5);
    const wood = ['#8a5836', '#603a24'] as const;
    const shingle = ['#5d4a3c', '#40322a'] as const;
    // Drei Dächer übereinander, daneben der schlanke Glockenturm
    wall(ctx, c, 0.04, 0.38, 0, 0.16, ...wood);
    line(ctx, c('#4a2d1d'), 0.01, [-0.28, -0.18, -0.08, 0.02, 0.12, 0.22, 0.32].map((x) => [x, 0, x, 0.16] as const));
    roof(ctx, c, 0.04, 0.45, 0.16, 0.16, ...shingle, 0.28);
    wall(ctx, c, 0.04, 0.26, 0.3, 0.42, ...wood);
    windows(ctx, c, -0.12, 0.2, 0.33, 5, 0.03, 0.05, '#e8d9a8');
    roof(ctx, c, 0.04, 0.33, 0.42, 0.24, ...shingle, 0.14);
    wall(ctx, c, 0.04, 0.08, 0.62, 0.72, ...wood);
    roof(ctx, c, 0.04, 0.11, 0.72, 0.2, ...shingle);
    wall(ctx, c, -0.42, 0.09, 0, 0.5, ...wood);
    roof(ctx, c, -0.42, 0.13, 0.5, 0.12, ...shingle, 0.07);
    wall(ctx, c, -0.42, 0.065, 0.6, 0.72, ...wood);
    roof(ctx, c, -0.42, 0.1, 0.72, 0.28, ...COPPER);
    // Drachenköpfe an den Firsten
    line(ctx, c('#c99a5a'), 0.016, [[-0.24, 0.32, -0.31, 0.39], [0.32, 0.32, 0.39, 0.39], [-0.1, 0.66, -0.17, 0.73], [0.18, 0.66, 0.25, 0.73]]);
    shape(ctx, c('#3b271b'), [[-0.02, 0], [0.1, 0], [0.1, 0.1], [0.04, 0.14], [-0.02, 0.1]]);
  },
  nuerburg(ctx, c) {
    // Ruine auf einem Basaltkegel
    shape(ctx, c('#5d6a55'), [[-0.7, -0.03], [0.7, -0.03], [0.46, 0.2], [-0.44, 0.2]]);
    blob(ctx, c('#3f6b3c'), [[-0.5, 0.07, 0.1], [0.52, 0.06, 0.1], [0.2, 0.05, 0.08], [-0.2, 0.05, 0.08]]);
    const stone = ['#a79b8a', '#756b5e'] as const;
    wall(ctx, c, 0, 0.46, 0.17, 0.34, ...stone, 0.15);
    shape(ctx, c(stone[0]), [[-0.46, 0.34], [-0.34, 0.34], [-0.34, 0.42], [-0.4, 0.46], [-0.46, 0.4]]);
    shape(ctx, c(stone[0]), [[0.22, 0.34], [0.46, 0.34], [0.46, 0.47], [0.4, 0.5], [0.34, 0.41], [0.27, 0.46]]);
    windows(ctx, c, 0.28, 0.41, 0.36, 2, 0.035, 0.05, '#3f3a36');
    wall(ctx, c, -0.05, 0.12, 0.2, 0.9, '#b8ab98', '#7f7567');
    for (const x of [-0.145, -0.05, 0.045]) wall(ctx, c, x, 0.028, 0.9, 0.96, '#b8ab98', '#7f7567');
    windows(ctx, c, -0.02, -0.02, 0.45, 1, 0.03, 0.08, '#3f3a36');
    windows(ctx, c, -0.02, -0.02, 0.7, 1, 0.03, 0.08, '#3f3a36');
    for (const x of [-0.42, 0.18]) wall(ctx, c, x, 0.06, 0.17, 0.5, ...stone);
  },
  laach(ctx, c) {
    shape(ctx, c('#5b9ab0'), [[-1.2, -0.07], [1.1, -0.07], [1.2, 0], [-1.1, 0]]);
    footShadow(ctx, 0.8);
    const stone = ['#d9bf92', '#a88f69'] as const;
    // Romanische Basilika mit sechs Türmen
    wall(ctx, c, 0, 0.56, 0, 0.34, ...stone, 0.08);
    roof(ctx, c, 0, 0.58, 0.34, 0.14, ...SLATE, 0.5);
    windows(ctx, c, -0.32, 0.34, 0.1, 8, 0.03, 0.09);
    line(ctx, c('#8a5f45'), 0.012, [[-0.56, 0.26, 0.56, 0.26]]);
    const spire = (x: number, half: number, y: number, h: number) => {
      wall(ctx, c, x, half, 0, y, ...stone);
      windows(ctx, c, x - half * 0.35, x + half * 0.45, y - 0.1, 2, 0.022, 0.06);
      windows(ctx, c, x - half * 0.35, x + half * 0.45, y - 0.22, 2, 0.022, 0.06);
      roof(ctx, c, x, half * 1.12, y, h, ...SLATE);
    };
    spire(-0.68, 0.055, 0.62, 0.14);
    spire(-0.4, 0.055, 0.62, 0.14);
    spire(-0.54, 0.1, 0.78, 0.2);
    spire(0.36, 0.05, 0.6, 0.15);
    spire(0.68, 0.05, 0.6, 0.15);
    spire(0.52, 0.11, 0.62, 0.2);
  },
  eltz(ctx, c) {
    shape(ctx, c('#6f6a5e'), [[-0.5, -0.03], [0.5, -0.03], [0.38, 0.24], [-0.36, 0.24]]);
    shape(ctx, c('#8f897a'), [[0, -0.03], [0.5, -0.03], [0.38, 0.24], [0.04, 0.24]]);
    blob(ctx, c('#2f5a3c'), [[-0.48, 0.05, 0.11], [0.5, 0.04, 0.11], [-0.36, 0.14, 0.07], [0.38, 0.13, 0.07], [0.02, 0.02, 0.08]]);
    const wallTone = ['#d9c9a8', '#a39476'] as const;
    // Dicht gedrängte Wohntürme mit Fachwerk und Erkern
    for (const [x, half, y, h, top] of [[-0.24, 0.1, 0.62, 0.2, 0.03], [0.24, 0.1, 0.66, 0.2, 0.03], [-0.06, 0.1, 0.74, 0.22, 0.03], [0.1, 0.075, 0.68, 0.2, 0]] as const) {
      wall(ctx, c, x, half, 0.22, y, ...wallTone);
      wall(ctx, c, x, half * 1.06, y - 0.12, y, '#f3ead8', '#c3b8a2');
      line(ctx, c('#8a3b2c'), 0.01, [[x - half, y - 0.12, x + half, y - 0.12], [x - half, y - 0.06, x + half, y - 0.06], [x - half * 0.5, y - 0.12, x - half * 0.5, y], [x, y - 0.12, x, y], [x + half * 0.5, y - 0.12, x + half * 0.5, y]]);
      windows(ctx, c, x - half * 0.5, x + half * 0.5, y - 0.22, 2, 0.028, 0.05);
      windows(ctx, c, x - half * 0.5, x + half * 0.5, y - 0.33, 2, 0.028, 0.05);
      roof(ctx, c, x, half * 1.2, y, h, ...SLATE, top);
    }
    for (const [x, y] of [[-0.34, 0.6], [0.34, 0.62], [-0.15, 0.72]] as const) tower(ctx, c, x, 0.028, y, 0.13, wallTone, SLATE, 0.36);
    wall(ctx, c, 0, 0.36, 0.2, 0.32, '#c3b494', '#8f8269', 0.2);
    shape(ctx, c('#4a4038'), [[-0.04, 0.2], [0.05, 0.2], [0.05, 0.27], [0, 0.3], [-0.04, 0.27]]);
  },
  westerhever(ctx, c) {
    footShadow(ctx, 0.4);
    // Warft mit den beiden gleichen Wärterhäusern
    shape(ctx, c('#86ad58'), [[-0.62, -0.02], [0.62, -0.02], [0.45, 0.06], [-0.45, 0.06]]);
    for (const x of [-0.3, 0.3]) {
      wall(ctx, c, x, 0.12, 0.05, 0.15, ...WHITE);
      roof(ctx, c, x, 0.14, 0.15, 0.1, ...TILE, 0.08);
      windows(ctx, c, x - 0.06, x + 0.07, 0.08, 3, 0.02, 0.035);
    }
    const half = (y: number) => 0.075 - 0.03 * y;
    for (let n = 0; n < 7; n++) {
      const a = 0.05 + n * 0.107;
      const b = a + 0.107;
      shape(ctx, c(n % 2 ? '#f6f1e6' : '#c33f38'), [[-half(a), a], [half(a), a], [half(b), b], [-half(b), b]]);
    }
    shape(ctx, 'rgba(30,40,60,0.25)', [[-0.075, 0.05], [-0.02, 0.05], [-0.014, 0.8], [-0.051, 0.8]]);
    shape(ctx, c('#333b44'), [[-0.085, 0.8], [0.085, 0.8], [0.085, 0.82], [-0.085, 0.82]]);
    shape(ctx, c('#ffe9a8'), [[-0.042, 0.82], [0.042, 0.82], [0.042, 0.9], [-0.042, 0.9]]);
    roof(ctx, c, 0, 0.06, 0.9, 0.1, '#444d57', '#2c343c');
  },
  kugelbake(ctx, c) {
    footShadow(ctx, 0.3);
    const wood = c('#6b4d35');
    line(ctx, wood, 0.035, [[-0.24, 0, -0.03, 0.72], [0.24, 0, 0.03, 0.72], [0, 0, 0, 1]]);
    line(ctx, wood, 0.022, [[-0.2, 0.14, 0.2, 0.14], [-0.15, 0.32, 0.15, 0.32], [-0.1, 0.5, 0.1, 0.5], [-0.2, 0.14, 0.15, 0.32], [0.2, 0.14, -0.15, 0.32], [-0.15, 0.32, 0.1, 0.5], [0.15, 0.32, -0.1, 0.5]]);
    // Zwei Kugeln aus Latten, deshalb schimmert der Himmel durch
    ctx.strokeStyle = c('#7d5c40');
    ctx.lineWidth = 0.018;
    for (const [y, r] of [[0.68, 0.12], [0.88, 0.09]] as const)
      for (const w of [1, 0.55, 0.15]) {
        ctx.beginPath();
        ctx.ellipse(0, -y, r * w, r * 0.85, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
  },
  pfahlbauten(ctx, c) {
    shape(ctx, c('#e6d8ae'), [[-1, -0.02], [1, -0.02], [0.8, 0.03], [-0.85, 0.03]]);
    for (const [x, s] of [[-0.45, 1], [0.5, 0.82]] as const) {
      const deck = 0.42 * s;
      line(ctx, c('#5e4a3a'), 0.026, [-0.3, -0.15, 0, 0.15, 0.3].map((d) => [x + d * s, 0, x + d * s, deck] as const));
      line(ctx, c('#5e4a3a'), 0.014, [[x - 0.3 * s, 0.04, x - 0.15 * s, deck], [x + 0.3 * s, 0.04, x + 0.15 * s, deck], [x + 0.3 * s, deck, x + 0.46 * s, 0]]);
      wall(ctx, c, x, 0.38 * s, deck, deck + 0.04, '#a08466', '#7b6450');
      wall(ctx, c, x, 0.26 * s, deck + 0.04, deck + 0.25 * s, '#c79d6e', '#94714f');
      windows(ctx, c, x - 0.05 * s, x + 0.2 * s, deck + 0.09, 3, 0.07 * s, 0.1 * s, '#dff0f6');
      roof(ctx, c, x, 0.34 * s, deck + 0.25 * s, 0.24 * s, '#5b6470', '#3f4752', 0.16 * s);
    }
    line(ctx, c('#8b8f94'), 0.012, [[-0.45, 0.88, -0.45, 1]]);
    shape(ctx, c('#d6493a'), [[-0.44, 0.93], [-0.3, 0.965], [-0.44, 1]]);
  },
  schwerin(ctx, c) {
    // Die Schlossinsel liegt im See.
    shape(ctx, c('#79b3d2'), [[-1.15, -0.05], [1.05, -0.05], [1.15, 0.02], [-1.05, 0.02]]);
    shape(ctx, c('#7ca557'), [[-0.8, 0], [0.8, 0], [0.7, 0.05], [-0.7, 0.05]]);
    wall(ctx, c, 0, 0.6, 0.04, 0.34, ...SAND, 0.2);
    roof(ctx, c, 0, 0.62, 0.34, 0.12, ...SLATE, 0.52);
    for (const [x, w, h, r] of [[-0.6, 0.08, 0.46, 0.2], [0.6, 0.08, 0.48, 0.2], [-0.34, 0.07, 0.55, 0.2], [0.36, 0.06, 0.56, 0.18]] as const) tower(ctx, c, x, w, h, r, SAND, SLATE, 0.04);
    // Hauptturm mit goldener Kuppel
    wall(ctx, c, 0.02, 0.14, 0.04, 0.6, ...SAND);
    dome(ctx, c, 0.02, 0.6, 0.15, '#e9bd4c', '#b08630', 1.25);
    wall(ctx, c, 0.02, 0.04, 0.77, 0.87, '#e9bd4c', '#b08630');
    roof(ctx, c, 0.02, 0.05, 0.87, 0.13, '#e9bd4c', '#b08630');
    windows(ctx, c, -0.52, 0.54, 0.12, 13, 0.025, 0.05);
    windows(ctx, c, -0.52, 0.54, 0.23, 13, 0.025, 0.05);
    windows(ctx, c, -0.04, 0.09, 0.46, 3, 0.025, 0.07);
  },
  eichen(ctx, c) {
    footShadow(ctx, 0.6);
    // Knorriger, hohler Stamm, viel dicker als bei jedem anderen Baum
    shape(ctx, c('#7a6148'), [[-0.24, -0.02], [0.26, -0.02], [0.16, 0.12], [0.15, 0.34], [0.36, 0.56], [0.28, 0.6], [0.04, 0.44], [-0.12, 0.6], [-0.36, 0.62], [-0.16, 0.36], [-0.17, 0.12]]);
    shape(ctx, c('#54412f'), [[-0.24, -0.02], [-0.06, -0.02], [-0.05, 0.36], [-0.2, 0.6], [-0.36, 0.62], [-0.16, 0.36], [-0.17, 0.12]]);
    blob(ctx, c('#35291f'), [[0.05, 0.13, 0.045], [0.05, 0.19, 0.035]]);
    blob(ctx, c('#3b6434'), [[-0.46, 0.56, 0.19], [-0.24, 0.72, 0.2], [0.04, 0.78, 0.21], [0.3, 0.7, 0.2], [0.5, 0.54, 0.17], [0.02, 0.58, 0.15]]);
    blob(ctx, c('#56853f'), [[-0.38, 0.62, 0.13], [-0.14, 0.8, 0.13], [0.12, 0.82, 0.14], [0.36, 0.74, 0.14], [0.54, 0.58, 0.11]]);
    blob(ctx, c('#82ab54'), [[0.18, 0.88, 0.07], [0.42, 0.79, 0.07], [0.57, 0.62, 0.06], [-0.08, 0.86, 0.06], [-0.32, 0.68, 0.06]]);
  },
  treptowerTor(ctx, c) {
    footShadow(ctx, 0.5);
    wall(ctx, c, -0.52, 0.3, 0, 0.2, ...BRICK, 0.15);
    wall(ctx, c, 0.52, 0.3, 0, 0.2, ...BRICK, 0.1);
    wall(ctx, c, 0, 0.24, 0, 0.72, ...BRICK);
    // Stufengiebel mit weißen Blenden
    for (let n = 0; n < 4; n++) wall(ctx, c, 0, 0.24 - n * 0.058, 0.72 + n * 0.06, 0.79 + n * 0.06, ...BRICK);
    for (const x of [-0.17, -0.06, 0.06, 0.17]) {
      shape(ctx, c('#c98d76'), [[x - 0.025, 0.42], [x + 0.025, 0.42], [x + 0.025, 0.64], [x, 0.69], [x - 0.025, 0.64]]);
      ctx.fillStyle = c('#f0e4d2');
      ctx.fillRect(x - 0.012, -0.6, 0.024, 0.16);
    }
    windows(ctx, c, -0.06, 0.06, 0.78, 3, 0.022, 0.08, '#f0e4d2');
    line(ctx, c('#d9a48c'), 0.014, [[-0.24, 0.38, 0.24, 0.38], [-0.24, 0.72, 0.24, 0.72]]);
    shape(ctx, c('#3f2f2c'), [[-0.08, 0], [0.08, 0], [0.08, 0.2], [0, 0.29], [-0.08, 0.2]]);
    for (const x of [-0.22, 0.22]) roof(ctx, c, x, 0.035, 0.72, 0.13, ...BRICK);
    roof(ctx, c, 0, 0.03, 0.94, 0.06, ...BRICK);
  },
  kran(ctx, c) {
    footShadow(ctx, 0.45);
    shape(ctx, c('#6fa5c4'), [[0.3, -0.05], [1.1, -0.05], [1.1, 0.01], [0.34, 0.01]]);
    // Runder Holzbau, darüber der schräge Ausleger mit Seil
    wall(ctx, c, -0.08, 0.3, 0, 0.1, '#b9a68c', '#8d7e6b');
    wall(ctx, c, -0.08, 0.27, 0.1, 0.5, '#8a6a4c', '#5f4835');
    line(ctx, c('#5a4431'), 0.01, [-0.24, -0.14, -0.04, 0.06, 0.14].map((x) => [x, 0.1, x, 0.5] as const));
    windows(ctx, c, -0.02, 0.1, 0.28, 2, 0.05, 0.08, '#e8ddc6');
    roof(ctx, c, -0.08, 0.36, 0.5, 0.26, '#a56a4c', '#754835', 0.1);
    shape(ctx, c('#6d5540'), [[-0.14, 0.66], [0, 0.62], [0.62, 0.94], [0.6, 1]]);
    line(ctx, c('#4c3b2d'), 0.022, [[0.1, 0.5, 0.36, 0.8]]);
    line(ctx, c('#4c4640'), 0.01, [[0.58, 0.94, 0.58, 0.3]]);
    wall(ctx, c, 0.58, 0.07, 0.17, 0.3, '#d8c39a', '#a08c67');
    shape(ctx, c('#5d4635'), [[0.38, 0], [0.86, 0], [0.96, 0.1], [0.3, 0.1]]);
  },
  celle(ctx, c) {
    footShadow(ctx, 0.8);
    wall(ctx, c, 0, 0.72, 0, 0.42, ...WHITE, 0.12);
    roof(ctx, c, 0, 0.74, 0.42, 0.2, ...TILE, 0.62);
    // Weserrenaissance: Zwerchgiebel im Dach, dicke Türme an den Ecken
    for (const x of [-0.3, 0, 0.3]) {
      wall(ctx, c, x, 0.09, 0.4, 0.54, ...WHITE);
      roof(ctx, c, x, 0.1, 0.54, 0.12, ...WHITE);
      windows(ctx, c, x - 0.03, x + 0.03, 0.45, 2, 0.025, 0.06);
    }
    for (const x of [-0.7, 0.7]) {
      wall(ctx, c, x, 0.16, 0, 0.52, ...WHITE);
      dome(ctx, c, x, 0.52, 0.18, ...TILE, 1.1);
      wall(ctx, c, x, 0.05, 0.69, 0.79, ...WHITE);
      dome(ctx, c, x, 0.79, 0.065, ...COPPER, 1.2);
      line(ctx, c('#4d565c'), 0.01, [[x, 0.86, x, 1]]);
    }
    for (const y of [0.1, 0.26]) windows(ctx, c, -0.46, 0.46, y, 11, 0.032, 0.07);
    shape(ctx, c('#6b5a4c'), [[-0.05, 0], [0.05, 0], [0.05, 0.11], [0, 0.15], [-0.05, 0.11]]);
  },
  hebewerk(ctx, c) {
    footShadow(ctx, 0.8);
    // Oberer Kanal links, unterer rechts, dazwischen fährt der Trog zwischen vier Türmen.
    shape(ctx, c('#7fa558'), [[-1.25, -0.02], [-0.5, -0.02], [-0.5, 0.56], [-0.75, 0.56]]);
    wall(ctx, c, -0.62, 0.2, 0.5, 0.6, '#c3c8c8', '#969d9f');
    shape(ctx, c('#6fa5c4'), [[0.5, -0.04], [1.2, -0.04], [1.2, 0.02], [0.5, 0.02]]);
    for (const x of [-0.36, 0.4]) {
      wall(ctx, c, x, 0.09, 0, 0.94, '#d8dad5', '#a5abab');
      wall(ctx, c, x, 0.12, 0.94, 1, '#7f8d96', '#5d6a73');
      windows(ctx, c, x + 0.03, x + 0.03, 0.2, 1, 0.03, 0.62, '#8fa9b6');
    }
    line(ctx, c('#59656d'), 0.012, [-0.2, -0.06, 0.1, 0.24].map((x) => [x, 0.4, x, 0.95] as const));
    wall(ctx, c, 0.02, 0.44, 0.92, 0.96, '#8e9aa2', '#68747c');
    wall(ctx, c, 0.02, 0.46, 0.28, 0.4, '#4f86a8', '#38657f');
    // Ein Binnenschiff im Trog
    shape(ctx, c('#2f3b46'), [[-0.32, 0.38], [0.3, 0.38], [0.36, 0.46], [-0.34, 0.46]]);
    wall(ctx, c, -0.22, 0.07, 0.46, 0.55, ...WHITE);
    shape(ctx, c('#b35a42'), [[-0.1, 0.46], [0.28, 0.46], [0.26, 0.49], [-0.09, 0.49]]);
  },
  hermann(ctx, c) {
    footShadow(ctx, 0.3);
    wall(ctx, c, 0, 0.2, 0, 0.06, '#c9bda3', '#9a8f7a');
    wall(ctx, c, 0, 0.15, 0.06, 0.38, '#cbbfa5', '#978b74');
    for (const x of [-0.1, 0, 0.1]) shape(ctx, c('#6f6656'), [[x - 0.028, 0.09], [x + 0.028, 0.09], [x + 0.028, 0.27], [x, 0.32], [x - 0.028, 0.27]]);
    wall(ctx, c, 0, 0.175, 0.38, 0.42, '#d5caaf', '#a2967e');
    dome(ctx, c, 0, 0.42, 0.13, '#bdb39b', '#8c836f', 0.85);
    // Kupferfigur: Schild links, Schwert hoch erhoben
    shape(ctx, c('#5f9583'), [[-0.05, 0.52], [-0.01, 0.52], [0, 0.64], [0.02, 0.52], [0.06, 0.52], [0.05, 0.78], [-0.045, 0.78]]);
    shape(ctx, c('#477665'), [[-0.05, 0.52], [-0.01, 0.52], [-0.005, 0.78], [-0.045, 0.78]]);
    shape(ctx, c('#477665'), [[-0.11, 0.54], [-0.06, 0.54], [-0.055, 0.7], [-0.115, 0.7]]);
    blob(ctx, c('#5f9583'), [[0, 0.82, 0.032]]);
    shape(ctx, c('#5f9583'), [[-0.05, 0.86], [0, 0.845], [0.045, 0.875], [0.02, 0.84], [-0.02, 0.84]]);
    line(ctx, c('#5f9583'), 0.028, [[0.035, 0.75, 0.1, 0.86]]);
    line(ctx, c('#a3cfbf'), 0.014, [[0.1, 0.84, 0.115, 1]]);
  },
  sparrenburg(ctx, c) {
    footShadow(ctx, 0.7);
    shape(ctx, c('#8f846f'), [[-0.8, -0.03], [0.75, -0.03], [0.66, 0.2], [-0.7, 0.2]]);
    shape(ctx, c('#c4b799'), [[-0.25, -0.03], [0.75, -0.03], [0.66, 0.2], [-0.2, 0.2]]);
    wall(ctx, c, 0.32, 0.24, 0.2, 0.36, '#ddd0b2', '#ab9f85');
    roof(ctx, c, 0.32, 0.27, 0.36, 0.14, ...TILE, 0.18);
    windows(ctx, c, 0.2, 0.46, 0.25, 4, 0.025, 0.055);
    // Der runde Bergfried
    wall(ctx, c, -0.24, 0.11, 0.18, 0.82, '#cfc2a4', '#978b74');
    wall(ctx, c, -0.24, 0.135, 0.82, 0.88, '#dbcfb2', '#a2967e');
    for (const x of [-0.355, -0.28, -0.2, -0.125]) wall(ctx, c, x, 0.022, 0.88, 0.92, '#dbcfb2', '#a2967e');
    windows(ctx, c, -0.2, -0.2, 0.42, 1, 0.022, 0.07);
    windows(ctx, c, -0.2, -0.2, 0.64, 1, 0.022, 0.07);
    line(ctx, c('#5b5148'), 0.01, [[-0.24, 0.88, -0.24, 1.02]]);
    shape(ctx, c('#d6493a'), [[-0.235, 0.96], [-0.12, 0.985], [-0.235, 1.02]]);
    wall(ctx, c, -0.58, 0.13, 0, 0.28, '#b9ac90', '#857a66');
  },
  externsteine(ctx, c) {
    shape(ctx, c('#79aecb'), [[-1.1, -0.05], [0.9, -0.05], [1.05, 0.01], [-0.95, 0.01]]);
    pillar(ctx, c, -0.62, 0.15, 0.62, '#b3aa97', '#776f64');
    pillar(ctx, c, -0.3, 0.14, 0.86, '#bdb4a0', '#7d7568');
    pillar(ctx, c, 0.02, 0.12, 1, '#b8ae9b', '#776f64');
    pillar(ctx, c, 0.32, 0.13, 0.8, '#bdb4a0', '#7d7568');
    pillar(ctx, c, 0.66, 0.18, 0.46, '#b3aa97', '#776f64');
    // Steg zwischen den Felsen
    line(ctx, c('#5b4634'), 0.02, [[-0.2, 0.78, -0.06, 0.78]]);
    line(ctx, c('#5b4634'), 0.008, [[-0.2, 0.83, -0.06, 0.83], [-0.13, 0.78, -0.13, 0.83]]);
    blob(ctx, c('#4d7a43'), [[-0.66, 0.63, 0.05], [0.7, 0.47, 0.06], [0.6, 0.46, 0.045], [0.33, 0.81, 0.04]]);
  },
  koenigstein(ctx, c) {
    footShadow(ctx, 0.9);
    // Festungsmauer wächst aus dem Sandstein.
    shape(ctx, c('#b3966a'), [[-1.05, -0.03], [1.05, -0.03], [1, 0.3], [-1, 0.3]]);
    shape(ctx, c('#d3b888'), [[-0.55, -0.03], [1.05, -0.03], [1, 0.3], [-0.5, 0.3]]);
    line(ctx, c('#8f7853'), 0.012, [-0.75, -0.4, -0.1, 0.25, 0.6].map((x) => [x, 0, x + 0.02, 0.27] as const));
    wall(ctx, c, 0, 1.03, 0.3, 0.35, '#e0c89b', '#b89f74', 0.24);
    for (const [x, half, h] of [[-0.62, 0.22, 0.56], [-0.05, 0.26, 0.62], [0.56, 0.2, 0.54]] as const) {
      wall(ctx, c, x, half, 0.35, h, '#f1e6cd', '#c3b698', 0.2);
      roof(ctx, c, x, half * 1.1, h, 0.15, ...TILE, half * 0.75);
      windows(ctx, c, x - half * 0.7, x + half * 0.75, 0.42, 5, 0.03, 0.06);
    }
    tower(ctx, c, 0.27, 0.05, 0.8, 0.2, ['#f1e6cd', '#c3b698'], SLATE, 0.35);
    for (const x of [-0.98, 0.98]) tower(ctx, c, x, 0.05, 0.46, 0.13, ['#e0c89b', '#b89f74'], SLATE, 0.25);
  },
  barbarine(ctx, c) {
    footShadow(ctx, 0.4);
    pillar(ctx, c, -0.46, 0.2, 0.42);
    pillar(ctx, c, 0.44, 0.17, 0.3);
    // Schlanke Felsnadel mit dem Kopf, der ihr den Namen gab
    shape(ctx, c('#cdb084'), [[-0.16, -0.02], [0.17, -0.02], [0.11, 0.3], [0.13, 0.52], [0.07, 0.7], [0.1, 0.8], [0.08, 0.95], [0.01, 1], [-0.07, 0.95], [-0.08, 0.82], [-0.05, 0.71], [-0.1, 0.5], [-0.09, 0.28]]);
    shape(ctx, c('#8d7a62'), [[-0.16, -0.02], [-0.03, -0.02], [-0.02, 0.5], [-0.01, 0.72], [-0.03, 0.97], [-0.07, 0.95], [-0.08, 0.82], [-0.05, 0.71], [-0.1, 0.5], [-0.09, 0.28]]);
    line(ctx, c('#8d7a62'), 0.01, [[-0.06, 0.3, 0.11, 0.32], [-0.05, 0.52, 0.12, 0.51], [-0.03, 0.71, 0.07, 0.7]]);
    blob(ctx, c('#4d7a43'), [[-0.52, 0.43, 0.06], [-0.4, 0.43, 0.045], [0.46, 0.31, 0.05]]);
  },
  bastei(ctx, c) {
    pillar(ctx, c, -0.86, 0.22, 0.98);
    pillar(ctx, c, 0.86, 0.22, 0.94);
    pillar(ctx, c, -0.3, 0.12, 0.42);
    pillar(ctx, c, 0.32, 0.13, 0.46);
    // Steinbrücke mit hohen Bögen, durch die man den Himmel sieht
    ctx.fillStyle = c('#dcc398');
    ctx.beginPath();
    ctx.rect(-0.74, -0.78, 1.48, 0.62);
    const arches = [-0.555, -0.185, 0.185, 0.555];
    for (const x of arches) {
      ctx.moveTo(x + 0.13, -0.12);
      ctx.lineTo(x + 0.13, -0.56);
      ctx.arc(x, -0.56, 0.13, 0, Math.PI, true);
      ctx.lineTo(x - 0.13, -0.12);
      ctx.closePath();
    }
    ctx.fill('evenodd');
    ctx.fillStyle = c('#a68d68');
    for (const x of [-0.37, 0, 0.37]) ctx.fillRect(x - 0.055, -0.62, 0.03, 0.46);
    wall(ctx, c, 0, 0.76, 0.78, 0.83, '#ecd7ae', '#c0a77c', 0.1);
    pillar(ctx, c, 0, 0.13, 0.26);
    blob(ctx, c('#3f6b3f'), [[-0.94, 0.99, 0.06], [-0.8, 1, 0.045], [0.9, 0.95, 0.06], [0.78, 0.95, 0.04], [-0.55, 0.04, 0.09], [0.6, 0.04, 0.1], [-0.12, 0.02, 0.07], [0.18, 0.03, 0.07]]);
  },
  wartburg(ctx, c) {
    // Schmaler, steiler Felsrücken im Wald
    shape(ctx, c('#3f6440'), [[-1.15, -0.03], [1.15, -0.03], [0.82, 0.2], [0.5, 0.36], [-0.62, 0.36], [-0.86, 0.2]]);
    blob(ctx, c('#2f5a3c'), [[-0.9, 0.08, 0.12], [-0.62, 0.2, 0.11], [0.86, 0.09, 0.12], [0.6, 0.2, 0.1], [-0.2, 0.06, 0.1], [0.25, 0.07, 0.11]]);
    shape(ctx, c('#b9a889'), [[-0.5, 0.22], [0.42, 0.2], [0.55, 0.4], [-0.66, 0.4]]);
    // Vorburg mit Fachwerk links, der Palas mit Rundbogenfenstern rechts
    wall(ctx, c, -0.42, 0.24, 0.4, 0.54, '#efe6d0', '#bfb59e', 0.15);
    line(ctx, c('#5a3524'), 0.012, [[-0.66, 0.47, -0.18, 0.47], ...[-0.64, -0.52, -0.4, -0.28, -0.2].map((x) => [x, 0.4, x, 0.54] as const)]);
    roof(ctx, c, -0.42, 0.27, 0.54, 0.13, ...SLATE, 0.2);
    tower(ctx, c, -0.66, 0.06, 0.62, 0.14, ['#cfc0a0', '#9c8f76'], SLATE, 0.4);
    wall(ctx, c, 0.3, 0.3, 0.4, 0.62, '#d9c9a5', '#a89878', 0.12);
    roof(ctx, c, 0.3, 0.32, 0.62, 0.13, ...TILE, 0.26);
    windows(ctx, c, 0.08, 0.54, 0.43, 7, 0.03, 0.06);
    windows(ctx, c, 0.08, 0.54, 0.52, 7, 0.03, 0.06);
    // Der hohe Bergfried mit dem goldenen Kreuz
    wall(ctx, c, -0.06, 0.11, 0.4, 0.84, '#dccdab', '#a39373');
    for (const x of [-0.15, -0.06, 0.03]) wall(ctx, c, x, 0.022, 0.84, 0.88, '#dccdab', '#a39373');
    roof(ctx, c, -0.06, 0.08, 0.84, 0.08, '#8f9a92', '#66716b');
    windows(ctx, c, -0.04, -0.04, 0.68, 1, 0.05, 0.08);
    line(ctx, c('#e8c25a'), 0.022, [[-0.06, 0.9, -0.06, 1.04], [-0.11, 0.99, -0.01, 0.99]]);
  },
  inselsberg(ctx, c) {
    footShadow(ctx, 0.7);
    // Zwei Sendemasten, der Aussichtsturm und die Berggasthöfe
    for (const [x, h] of [[-0.3, 1], [0.34, 0.84]] as const) {
      wall(ctx, c, x, 0.05, 0, h * 0.55, '#e3e1da', '#a5a39b');
      for (let n = 0; n < 5; n++) wall(ctx, c, x, 0.028 - n * 0.003, h * (0.55 + n * 0.09), h * (0.64 + n * 0.09), n % 2 ? '#f6f1e6' : '#c33f38', n % 2 ? '#c4c1b9' : '#8f2f2a');
      wall(ctx, c, x, 0.095, h * 0.55, h * 0.59, '#c8c5bb', '#8f8d86');
      blob(ctx, c('#dfe4e6'), [[x - 0.07, h * 0.66, 0.035], [x + 0.07, h * 0.62, 0.03]]);
    }
    wall(ctx, c, 0.02, 0.075, 0, 0.42, '#cbbfa5', '#978b74');
    roof(ctx, c, 0.02, 0.095, 0.42, 0.14, ...SLATE);
    windows(ctx, c, 0.04, 0.04, 0.28, 1, 0.035, 0.07);
    for (const [x, half] of [[-0.62, 0.2], [0.66, 0.18]] as const) {
      wall(ctx, c, x, half, 0, 0.17, '#e9e2d0', '#b3ac9b', 0.2);
      roof(ctx, c, x, half * 1.1, 0.17, 0.12, ...SLATE, half * 0.6);
      windows(ctx, c, x - half * 0.5, x + half * 0.7, 0.05, 4, 0.03, 0.05);
    }
  },
  schneekopf(ctx, c) {
    footShadow(ctx, 0.55);
    // Die Hütte am Fuß
    wall(ctx, c, -0.46, 0.24, 0, 0.18, '#8a603f', '#63432c', 0.2);
    roof(ctx, c, -0.46, 0.28, 0.18, 0.15, ...SLATE, 0.1);
    windows(ctx, c, -0.56, -0.32, 0.05, 4, 0.04, 0.06, '#f1dfae');
    // Turm aus Stein mit bunten Klettergriffen und verglaster Kanzel
    wall(ctx, c, 0.14, 0.13, 0, 0.8, '#b7b1a6', '#837e75', 0.4);
    for (let n = 0; n < 16; n++) blob(ctx, c(['#d6493a', '#e8b53c', '#4f86a8', '#5d9a55'][n % 4]), [[0.11 + 0.13 * ((n * 7) % 5) / 5, 0.07 + n * 0.044, 0.016]]);
    wall(ctx, c, 0.14, 0.19, 0.8, 0.83, '#d5d1c6', '#99968d');
    wall(ctx, c, 0.14, 0.15, 0.83, 0.93, '#8fb4c6', '#66899b');
    line(ctx, c('#59656d'), 0.012, [0.04, 0.14, 0.24].map((x) => [x, 0.83, x, 0.93] as const));
    wall(ctx, c, 0.14, 0.19, 0.93, 0.955, '#d5d1c6', '#99968d');
    line(ctx, c('#59656d'), 0.012, [[0.14, 0.955, 0.14, 1.04]]);
  },
  arber(ctx, c) {
    footShadow(ctx, 0.9);
    // Felsen auf der kahlen Kuppe
    for (const [x, w, h] of [[-0.86, 0.14, 0.14], [0.88, 0.13, 0.11], [0.05, 0.16, 0.1]] as const) pillar(ctx, c, x, w, h, '#b9b6aa', '#7f7d74');
    // Die beiden Radartürme mit ihren weißen Kuppeln
    for (const [x, s] of [[-0.45, 1], [0.44, 0.86]] as const) {
      wall(ctx, c, x, 0.13 * s, 0, 0.58 * s, '#d8d4c8', '#9d988c', 0.4);
      windows(ctx, c, x + 0.02, x + 0.02, 0.2 * s, 1, 0.04, 0.18 * s);
      wall(ctx, c, x, 0.19 * s, 0.56 * s, 0.6 * s, '#c3c6c6', '#8f9395');
      blob(ctx, c('#b9c4cb'), [[x, 0.78 * s, 0.22 * s]]);
      blob(ctx, c('#e3eaec'), [[x + 0.03 * s, 0.8 * s, 0.18 * s]]);
      blob(ctx, c('#fbfcf9'), [[x + 0.06 * s, 0.83 * s, 0.11 * s]]);
    }
    // Gipfelkreuz
    line(ctx, c('#5b4331'), 0.028, [[0.02, 0.08, 0.02, 0.5], [-0.08, 0.4, 0.12, 0.4]]);
  },
  lusen(ctx, c) {
    // Blockmeer: viele kantige Felsblöcke, oben das Kreuz
    const tones = [['#c4c1b4', '#8a887e'], ['#b3b0a3', '#7c7a71'], ['#d2cfc2', '#96948a']] as const;
    for (let row = 0; row < 8; row++) {
      const half = 1.12 - row * 0.13;
      const count = Math.round(half * 9) + 1;
      for (let n = 0; n < count; n++) {
        const k = (row * 13 + n * 7) % 11;
        const x = -half + (2 * half * (n + 0.5)) / count + (k - 5) * 0.012;
        const y = row * 0.075 - 0.02 + (k % 3) * 0.012;
        const w = 0.085 + (k % 4) * 0.014;
        const h = 0.075 + (k % 5) * 0.012;
        const [light, dark] = tones[(row + n) % 3];
        shape(ctx, c(light), [[x - w, y], [x + w, y], [x + w * 0.75, y + h * 0.8], [x + w * 0.1, y + h], [x - w * 0.8, y + h * 0.7]]);
        shape(ctx, c(dark), [[x - w, y], [x - w * 0.2, y], [x - w * 0.35, y + h * 0.82], [x - w * 0.8, y + h * 0.7]]);
      }
    }
    line(ctx, c('#5b4331'), 0.028, [[0.02, 0.6, 0.02, 1], [-0.1, 0.88, 0.14, 0.88]]);
    // Ein paar junge Fichten am Rand
    for (const x of [-1.2, -1.04, 1.1, 1.22]) shape(ctx, c('#2f5a3c'), [[x - 0.07, 0], [x + 0.07, 0], [x, 0.22 + Math.abs(x) * 0.04]]);
  },
  baumei(ctx, c) {
    footShadow(ctx, 0.55);
    // Alte Bäume stehen mitten im Turm.
    for (const [x, h] of [[-0.14, 0.78], [0.12, 0.7]] as const) shape(ctx, c('#2f5a3c'), [[x - 0.14, 0.1], [x + 0.14, 0.1], [x, h]]);
    const half = (y: number) => 0.46 * Math.sin(Math.PI * (0.18 + 0.68 * y)) ** 0.9;
    // Das Ei aus Holzlamellen, durch die man hindurchsieht
    const wood = c('#c59a62');
    line(ctx, wood, 0.022, [-1, -0.72, -0.4, 0.4, 0.72, 1].flatMap((k) => [0, 1, 2, 3, 4, 5].map((n) => [k * half(n / 6.4), n / 6.4, k * half((n + 1) / 6.4), (n + 1) / 6.4] as const)));
    // Der Weg windet sich außen nach oben.
    ctx.strokeStyle = c('#8a6238');
    ctx.lineWidth = 0.032;
    for (const y of [0.14, 0.3, 0.46, 0.62, 0.78]) {
      ctx.beginPath();
      ctx.moveTo(-half(y), -y);
      ctx.quadraticCurveTo(0, -y + 0.04, half(y + 0.1), -y - 0.1);
      ctx.stroke();
    }
    wall(ctx, c, 0, half(0.93) * 1.1, 0.93, 0.96, '#d9b27a', '#a17c4a');
    line(ctx, c('#6c482d'), 0.01, [[-half(0.93), 1, half(0.93), 1], [-half(0.93), 0.96, -half(0.93), 1], [0, 0.96, 0, 1], [half(0.93), 0.96, half(0.93), 1]]);
  },
  radom(ctx, c) {
    footShadow(ctx, 0.45);
    wall(ctx, c, 0, 0.32, 0, 0.28, '#d2cdbf', '#9d988c');
    windows(ctx, c, -0.1, 0.24, 0.1, 4, 0.045, 0.07);
    blob(ctx, c('#b9c4cb'), [[0, 0.62, 0.38]]);
    blob(ctx, c('#dfe6e8'), [[0.05, 0.65, 0.32]]);
    blob(ctx, c('#f9faf7'), [[0.1, 0.7, 0.23]]);
    // Netz aus Dreiecken
    ctx.strokeStyle = c('#a3afb7');
    ctx.lineWidth = 0.01;
    ctx.beginPath();
    for (const w of [0.1, 0.25]) {
      ctx.moveTo(w, -0.62);
      ctx.ellipse(0, -0.62, w, 0.375, 0, 0, Math.PI * 2);
    }
    for (const y of [0.4, 0.52, 0.64, 0.76, 0.88]) {
      const half = Math.sqrt(0.38 ** 2 - (y - 0.62) ** 2);
      ctx.moveTo(-half, -y);
      ctx.lineTo(half, -y);
    }
    ctx.stroke();
  },
  fliegerdenkmal(ctx, c) {
    footShadow(ctx, 0.55);
    // Aufgeschichtete Basaltblöcke, obenauf der Adler
    const rows = [[0.5, 0], [0.42, 0.12], [0.33, 0.24], [0.24, 0.36], [0.17, 0.48]] as const;
    rows.forEach(([half, y], n) => {
      wall(ctx, c, 0, half, y, y + 0.125, n % 2 ? '#8e8c86' : '#9c9a92', '#66655f', 0.4);
      line(ctx, c('#5d5c57'), 0.009, [-0.5, 0, 0.5].map((t) => [t * half + 0.04 * (n % 2), y, t * half + 0.04 * (n % 2), y + 0.12] as const));
    });
    shape(ctx, c('#4f463a'), [[-0.06, 0.6], [0.06, 0.6], [0.08, 0.78], [0.04, 0.9], [-0.03, 0.9], [-0.07, 0.78]]);
    shape(ctx, c('#5f5546'), [[0.02, 0.86], [0.42, 1], [0.34, 0.86], [0.24, 0.78], [0.06, 0.7]]);
    shape(ctx, c('#3d362d'), [[-0.02, 0.86], [-0.42, 1], [-0.34, 0.86], [-0.24, 0.78], [-0.06, 0.7]]);
    blob(ctx, c('#6b6050'), [[0.02, 0.92, 0.04]]);
    shape(ctx, c('#d9b45a'), [[0.05, 0.94], [0.1, 0.91], [0.05, 0.9]]);
  },
  fulda(ctx, c) {
    footShadow(ctx, 0.7);
    wall(ctx, c, 0.05, 0.58, 0, 0.32, ...SAND, 0.15);
    roof(ctx, c, 0.05, 0.6, 0.32, 0.12, ...SLATE, 0.5);
    // Vierungskuppel hinter der Doppelturmfassade
    wall(ctx, c, 0.34, 0.14, 0.42, 0.54, ...SAND);
    dome(ctx, c, 0.34, 0.54, 0.16, ...SLATE, 1.05);
    wall(ctx, c, 0.34, 0.03, 0.7, 0.77, ...SAND);
    dome(ctx, c, 0.34, 0.77, 0.035, ...SLATE);
    wall(ctx, c, -0.24, 0.16, 0, 0.5, '#ecdcb8', '#bcab89');
    roof(ctx, c, -0.24, 0.17, 0.5, 0.09, '#ecdcb8', '#bcab89');
    for (const x of [-0.46, -0.02]) {
      wall(ctx, c, x, 0.09, 0, 0.7, ...SAND);
      windows(ctx, c, x + 0.02, x + 0.02, 0.5, 1, 0.05, 0.13);
      windows(ctx, c, x + 0.02, x + 0.02, 0.22, 1, 0.04, 0.12);
      dome(ctx, c, x, 0.7, 0.095, ...SLATE, 1.1);
      wall(ctx, c, x, 0.035, 0.79, 0.87, ...SAND);
      dome(ctx, c, x, 0.87, 0.045, ...SLATE, 1.1);
      line(ctx, c('#e0b84f'), 0.012, [[x, 0.91, x, 1], [x - 0.022, 0.965, x + 0.022, 0.965]]);
    }
    shape(ctx, c('#5a4a3c'), [[-0.29, 0], [-0.19, 0], [-0.19, 0.13], [-0.24, 0.18], [-0.29, 0.13]]);
    windows(ctx, c, 0.14, 0.56, 0.12, 5, 0.035, 0.11);
  },
  hohenzollern(ctx, c) {
    footShadow(ctx, 0.75);
    // Bastionen rund um den Bergkegel
    shape(ctx, c('#a79b84'), [[-0.82, -0.03], [0.82, -0.03], [0.74, 0.2], [-0.74, 0.2]]);
    shape(ctx, c('#cbbfa4'), [[-0.3, -0.03], [0.82, -0.03], [0.74, 0.2], [-0.26, 0.2]]);
    for (let x = -0.7; x < 0.74; x += 0.1) wall(ctx, c, x, 0.025, 0.2, 0.235, '#cbbfa4', '#a79b84');
    wall(ctx, c, 0, 0.5, 0.18, 0.44, ...SAND, 0.2);
    roof(ctx, c, 0, 0.52, 0.44, 0.13, ...SLATE, 0.42);
    windows(ctx, c, -0.42, 0.44, 0.27, 11, 0.024, 0.08);
    for (const [x, half, h, r] of [[-0.56, 0.055, 0.5, 0.2], [-0.32, 0.05, 0.68, 0.24], [-0.06, 0.045, 0.6, 0.2], [0.16, 0.06, 0.74, 0.26], [0.38, 0.045, 0.62, 0.21], [0.58, 0.055, 0.48, 0.18]] as const) tower(ctx, c, x, half, h, r, ['#e6d9ba', '#ad9f82'], SLATE, 0.18);
    line(ctx, c('#57504a'), 0.008, [[0.16, 0.98, 0.16, 1.04]]);
    shape(ctx, c('#2f3338'), [[0.165, 1.01], [0.26, 1.025], [0.165, 1.04]]);
  },
  lichtenstein(ctx, c) {
    footShadow(ctx, 0.5);
    pillar(ctx, c, 0.05, 0.36, 0.46, '#e2dccb', '#a39d90');
    pillar(ctx, c, -0.42, 0.14, 0.24, '#d8d1c0', '#9a9486');
    // Zugbrücke von links auf den Felsen
    line(ctx, c('#6b513b'), 0.022, [[-0.75, 0.42, -0.26, 0.42]]);
    line(ctx, c('#6b513b'), 0.016, [[-0.6, 0, -0.6, 0.42], [-0.42, 0.2, -0.42, 0.42]]);
    wall(ctx, c, 0.08, 0.22, 0.42, 0.62, '#efe3c5', '#b9ac8e');
    // Treppengiebel
    for (let n = 0; n < 4; n++) wall(ctx, c, 0.08, 0.22 - n * 0.055, 0.62 + n * 0.04, 0.67 + n * 0.04, '#efe3c5', '#b9ac8e');
    windows(ctx, c, -0.02, 0.22, 0.49, 4, 0.03, 0.07);
    windows(ctx, c, 0.05, 0.13, 0.65, 2, 0.025, 0.05);
    // Schlanker Rundturm
    wall(ctx, c, -0.17, 0.065, 0.4, 0.9, '#e6d9ba', '#ad9f82');
    wall(ctx, c, -0.17, 0.085, 0.9, 0.95, '#efe3c5', '#b9ac8e');
    for (const x of [-0.24, -0.17, -0.1]) wall(ctx, c, x, 0.016, 0.95, 0.98, '#efe3c5', '#b9ac8e');
    windows(ctx, c, -0.15, -0.15, 0.7, 1, 0.022, 0.06);
    blob(ctx, c('#4d7a43'), [[0.42, 0.1, 0.12], [-0.3, 0.06, 0.1], [0.36, 0.3, 0.05]]);
  },
  ulm(ctx, c) {
    footShadow(ctx, 0.5);
    wall(ctx, c, 0.3, 0.34, 0, 0.2, ...SAND, 0.1);
    roof(ctx, c, 0.3, 0.35, 0.2, 0.15, ...TILE, 0.3);
    for (let n = 0; n < 6; n++) {
      wall(ctx, c, 0.1 + n * 0.1, 0.012, 0, 0.22, ...SAND);
      roof(ctx, c, 0.1 + n * 0.1, 0.016, 0.22, 0.05, ...SAND);
    }
    windows(ctx, c, 0.15, 0.55, 0.05, 5, 0.032, 0.11);
    for (const x of [0.5, 0.6]) tower(ctx, c, x, 0.03, 0.4, 0.14, SAND, SAND);
    // Der Westturm wird nach oben immer schlanker.
    wall(ctx, c, -0.1, 0.125, 0, 0.36, '#d9c8a2', '#a39373');
    wall(ctx, c, -0.1, 0.105, 0.36, 0.56, '#e0d0ab', '#a99979');
    wall(ctx, c, -0.1, 0.07, 0.56, 0.68, '#e6d7b4', '#af9f80');
    roof(ctx, c, -0.1, 0.066, 0.68, 0.32, '#d9c8a2', '#a39373', 0.004);
    for (const x of [-0.215, 0.015]) roof(ctx, c, x, 0.02, 0.36, 0.13, ...SAND);
    for (const x of [-0.195, -0.005]) roof(ctx, c, x, 0.018, 0.56, 0.11, ...SAND);
    windows(ctx, c, -0.15, -0.05, 0.4, 2, 0.04, 0.12);
    windows(ctx, c, -0.14, -0.06, 0.58, 2, 0.028, 0.08);
    windows(ctx, c, -0.1, -0.1, 0.18, 1, 0.09, 0.12);
    shape(ctx, c('#4a3d33'), [[-0.15, 0], [-0.05, 0], [-0.05, 0.1], [-0.1, 0.15], [-0.15, 0.1]]);
  },
  feldberg(ctx, c) {
    footShadow(ctx, 0.35);
    wall(ctx, c, 0.26, 0.2, 0, 0.15, ...WHITE);
    roof(ctx, c, 0.26, 0.24, 0.15, 0.1, '#7a5d46', '#573f2f', 0.13);
    windows(ctx, c, 0.18, 0.4, 0.05, 3, 0.04, 0.05);
    wall(ctx, c, 0, 0.085, 0, 0.6, '#e3e0d6', '#a9a79f');
    wall(ctx, c, 0, 0.14, 0.6, 0.64, '#c8c5bb', '#8f8d86');
    wall(ctx, c, 0, 0.11, 0.64, 0.73, '#8fb4c6', '#66899b');
    wall(ctx, c, 0, 0.14, 0.73, 0.76, '#c8c5bb', '#8f8d86');
    windows(ctx, c, 0.03, 0.03, 0.16, 1, 0.025, 0.34, '#8fb4c6');
    for (let n = 0; n < 4; n++) wall(ctx, c, 0, 0.018, 0.76 + n * 0.06, 0.82 + n * 0.06, n % 2 ? '#f4f0e6' : '#cf4a3c', n % 2 ? '#c4c1b9' : '#96352b');
  },
  stblasien(ctx, c) {
    footShadow(ctx, 0.8);
    wall(ctx, c, 0.62, 0.3, 0, 0.3, ...WHITE, 0.1);
    roof(ctx, c, 0.62, 0.32, 0.3, 0.12, ...TILE, 0.24);
    windows(ctx, c, 0.48, 0.86, 0.09, 6, 0.03, 0.06);
    windows(ctx, c, 0.48, 0.86, 0.2, 6, 0.03, 0.06);
    // Rundbau mit mächtiger Kuppel, davor die Säulenhalle
    wall(ctx, c, -0.1, 0.42, 0, 0.36, ...WHITE);
    wall(ctx, c, -0.1, 0.37, 0.36, 0.46, ...WHITE);
    dome(ctx, c, -0.1, 0.46, 0.37, '#7d8d88', '#56655f', 1.16);
    line(ctx, c('#5f6f69'), 0.01, [[-0.1, 0.88, -0.1, 0.47], [0.06, 0.84, 0.13, 0.47], [-0.26, 0.84, -0.33, 0.47]]);
    blob(ctx, c('#e8c25a'), [[-0.1, 0.91, 0.03]]);
    line(ctx, c('#e8c25a'), 0.012, [[-0.1, 0.92, -0.1, 1], [-0.13, 0.97, -0.07, 0.97]]);
    wall(ctx, c, -0.1, 0.24, 0.24, 0.29, '#fbf6ea', '#d2cdc3');
    roof(ctx, c, -0.1, 0.25, 0.29, 0.09, '#fbf6ea', '#d2cdc3');
    shape(ctx, c('#6f6a64'), [[-0.32, 0], [0.12, 0], [0.12, 0.24], [-0.32, 0.24]]);
    for (const x of [-0.31, -0.2, 0, 0.11]) wall(ctx, c, x, 0.02, 0, 0.24, '#fbf6ea', '#cfcac0');
    for (const x of [-0.46, 0.26]) wall(ctx, c, x, 0.07, 0, 0.42, ...WHITE);
  },
  kuckucksuhr(ctx, c) {
    footShadow(ctx, 0.55);
    wall(ctx, c, 0, 0.36, 0, 0.6, '#9a6a42', '#6c482d', 0.2);
    line(ctx, c('#6c482d'), 0.008, [0.12, 0.22, 0.32, 0.42, 0.52].map((y) => [-0.36, y, 0.36, y] as const));
    // Tief gezogenes Schwarzwalddach
    shape(ctx, c('#5a3d2a'), [[-0.58, 0.46], [-0.5, 0.42], [0, 0.88], [0.5, 0.42], [0.58, 0.46], [0, 1]]);
    shape(ctx, c('#9a6a42'), [[-0.36, 0.55], [0.36, 0.55], [0, 0.88]]);
    // Türchen mit Kuckuck
    shape(ctx, c('#3b271b'), [[-0.065, 0.64], [0.065, 0.64], [0.065, 0.74], [0, 0.78], [-0.065, 0.74]]);
    blob(ctx, c('#e9d9b4'), [[0.01, 0.68, 0.032], [0.035, 0.715, 0.022]]);
    shape(ctx, c('#e2882f'), [[0.055, 0.725], [0.095, 0.712], [0.055, 0.703]]);
    // Zifferblatt
    blob(ctx, c('#4a3020'), [[0, 0.38, 0.185]]);
    blob(ctx, c('#f3e7c8'), [[0, 0.38, 0.145]]);
    blob(ctx, c('#8a5b38'), [[0, 0.38, 0.09]]);
    line(ctx, c('#fdf7e6'), 0.02, [[0, 0.38, 0.07, 0.45], [0, 0.38, -0.02, 0.5]]);
    blob(ctx, c('#4d7f42'), [[-0.3, 0.56, 0.055], [0.3, 0.56, 0.055], [-0.2, 0.62, 0.045], [0.2, 0.62, 0.045]]);
    blob(ctx, c('#cf4a3c'), [[-0.28, 0.57, 0.018], [0.28, 0.57, 0.018]]);
    shape(ctx, c('#4a3020'), [[0.18, 0], [0.29, 0], [0.29, 0.17], [0.18, 0.17]]);
    windows(ctx, c, -0.26, -0.12, 0.06, 2, 0.08, 0.09, '#f1dfae');
  },
  neuschwanstein(ctx, c) {
    // Felskopf mit Wald, darauf das helle Schloss
    shape(ctx, c('#8b8f8a'), [[-0.62, -0.03], [0.66, -0.03], [0.5, 0.16], [0.42, 0.3], [-0.38, 0.3], [-0.5, 0.14]]);
    shape(ctx, c('#b8b9ae'), [[-0.05, -0.03], [0.66, -0.03], [0.5, 0.16], [0.42, 0.3], [0, 0.3], [0.08, 0.14]]);
    blob(ctx, c('#2f5a3c'), [[-0.56, 0.06, 0.1], [-0.46, 0.15, 0.07], [0.58, 0.05, 0.1], [0.5, 0.15, 0.06], [-0.2, 0.03, 0.09], [0.22, 0.02, 0.08]]);
    // Torbau rechts aus rotem Ziegel
    wall(ctx, c, 0.37, 0.07, 0.28, 0.43, '#c9775c', '#96513f');
    roof(ctx, c, 0.37, 0.085, 0.43, 0.06, ...SLATE, 0.04);
    for (const x of [0.29, 0.45]) tower(ctx, c, x, 0.025, 0.45, 0.09, WHITE, SLATE, 0.28);
    // Ritterhaus und Palas
    wall(ctx, c, 0.18, 0.14, 0.28, 0.48, '#f8f5ec', '#cfd0cd');
    roof(ctx, c, 0.18, 0.15, 0.48, 0.07, ...SLATE, 0.12);
    wall(ctx, c, -0.17, 0.2, 0.28, 0.62, '#fbf8f0', '#cfd0cd', 0.25);
    roof(ctx, c, -0.17, 0.215, 0.62, 0.13, ...SLATE, 0.13);
    for (const y of [0.35, 0.44, 0.53]) windows(ctx, c, -0.31, -0.02, y, 7, 0.018, 0.045, '#6a6f7a');
    windows(ctx, c, 0.08, 0.28, 0.37, 5, 0.018, 0.045, '#6a6f7a');
    // Hoher Nordturm, Treppenturm und Erker
    wall(ctx, c, 0.05, 0.042, 0.28, 0.8, '#fbf8f0', '#c9cbc9');
    wall(ctx, c, 0.05, 0.056, 0.76, 0.81, '#fbf8f0', '#c9cbc9');
    roof(ctx, c, 0.05, 0.062, 0.81, 0.19, ...SLATE);
    tower(ctx, c, 0.115, 0.02, 0.7, 0.11, ['#fbf8f0', '#c9cbc9'], SLATE, 0.45);
    tower(ctx, c, -0.37, 0.034, 0.66, 0.15, ['#fbf8f0', '#c9cbc9'], SLATE, 0.28);
    tower(ctx, c, -0.01, 0.024, 0.68, 0.12, ['#fbf8f0', '#c9cbc9'], SLATE, 0.5);
    windows(ctx, c, 0.06, 0.06, 0.64, 1, 0.016, 0.05, '#6a6f7a');
  },
  bartholomae(ctx, c) {
    shape(ctx, c('#4f9a93'), [[-1.2, -0.06], [1.1, -0.06], [1.2, 0.02], [-1.1, 0.02]]);
    shape(ctx, c('#86ad58'), [[-0.8, 0], [0.85, 0], [0.72, 0.05], [-0.7, 0.05]]);
    wall(ctx, c, 0.52, 0.2, 0.04, 0.24, ...WHITE);
    roof(ctx, c, 0.52, 0.24, 0.24, 0.13, '#8a5b40', '#64402d', 0.16);
    windows(ctx, c, 0.42, 0.65, 0.1, 4, 0.035, 0.05);
    wall(ctx, c, 0, 0.36, 0.04, 0.38, '#fbf6ea', '#cfcac0', 0.15);
    // Rote Kuppeln und Zwiebeltürme
    const red = ['#c8483c', '#8f2f2a'] as const;
    dome(ctx, c, -0.24, 0.38, 0.17, ...red, 0.95);
    dome(ctx, c, 0.24, 0.38, 0.17, ...red, 0.95);
    wall(ctx, c, 0, 0.19, 0.36, 0.42, '#fbf6ea', '#cfcac0');
    dome(ctx, c, 0, 0.42, 0.19, ...red, 0.95);
    windows(ctx, c, -0.24, 0.26, 0.15, 5, 0.045, 0.12);
    for (const [x, h] of [[-0.42, 0.62], [0.06, 0.7]] as const) {
      wall(ctx, c, x, 0.06, 0.04, h, '#fbf6ea', '#cfcac0');
      windows(ctx, c, x + 0.01, x + 0.01, h - 0.13, 1, 0.035, 0.08);
      blob(ctx, c(red[1]), [[x, h + 0.06, 0.078]]);
      blob(ctx, c(red[0]), [[x + 0.018, h + 0.065, 0.055]]);
      roof(ctx, c, x, 0.032, h + 0.12, 0.09, ...red);
      line(ctx, c('#e8c25a'), 0.01, [[x, h + 0.2, x, h + 0.29], [x - 0.02, h + 0.26, x + 0.02, h + 0.26]]);
    }
  },
  schanze(ctx, c) {
    footShadow(ctx, 0.3);
    // Freitragender Anlauf, Schanzentisch und Aufsprunghang
    shape(ctx, c('#7fa15a'), [[-0.2, -0.03], [1.2, -0.03], [0.62, 0.1], [0.28, 0.34], [0.02, 0.38], [-0.2, 0.3]]);
    shape(ctx, c('#f4f6f7'), [[0.1, 0.33], [0.28, 0.34], [0.62, 0.1], [1.05, -0.01], [1.1, -0.03], [0.62, 0.05], [0.26, 0.27]]);
    shape(ctx, c('#8f9ba4'), [[-0.76, -0.03], [-0.62, -0.03], [-0.34, 0.5], [-0.42, 0.54]]);
    shape(ctx, c('#c5ced4'), [[-0.68, -0.03], [-0.62, -0.03], [-0.34, 0.5], [-0.38, 0.52]]);
    line(ctx, c('#d3dadd'), 0.05, [[-0.64, 0.93, -0.3, 0.56], [-0.3, 0.56, 0.02, 0.385]]);
    line(ctx, c('#6f7c86'), 0.014, [[-0.66, 0.9, -0.32, 0.53], [-0.32, 0.53, 0, 0.36], [-0.5, 0.74, -0.4, 0.54], [-0.2, 0.47, -0.12, 0.32]]);
    line(ctx, c('#f7f9fa'), 0.02, [[-0.62, 0.945, -0.29, 0.585], [-0.29, 0.585, 0.02, 0.41]]);
    wall(ctx, c, -0.67, 0.075, 0.88, 0.98, '#7fa9c0', '#587d93');
    wall(ctx, c, -0.67, 0.09, 0.98, 1, '#e8ecee', '#aab3b8');
    for (const x of [0.5, 0.75]) blob(ctx, c('#2f5a3c'), [[x, 0, 0.06]]);
  },
};

/** Für die kleinen Fotos am Flugplatz: eine Einheit hoch, auf dem Ursprung */
export const paintSight: (ctx: Ctx, id: SightId, color: Color) => void = (ctx, id, color) => PAINTERS[id](ctx, color);

interface Sheet {
  canvas: HTMLCanvasElement;
  key: string;
  used: number;
}
const sheets = new Map<SightId, Sheet>();
/** Platz um das Bild, in Einheiten */
const HALF = 1.3;
const TOP = 1.08;
const BELOW = 0.1;
let frame = 0;

function sheetOf(id: SightId, h: number, p: Palette): HTMLCanvasElement {
  // Nur neu malen, wenn sich Größe oder Licht merklich ändern.
  const size = Math.max(32, Math.ceil((h * 1.1) / 32) * 32);
  const key = `${size}:${Math.round(p.tintAmount * 90)}:${p.tint.map((v) => v >> 3)}`;
  let sheet = sheets.get(id);
  if (!sheet) sheets.set(id, (sheet = { canvas: document.createElement('canvas'), key: '', used: 0 }));
  sheet.used = frame;
  if (sheet.key !== key) {
    sheet.key = key;
    sheet.canvas.width = Math.ceil(size * 2 * HALF);
    sheet.canvas.height = Math.ceil(size * (TOP + BELOW));
    const ctx = sheet.canvas.getContext('2d')!;
    ctx.setTransform(size, 0, 0, size, size * HALF, size * TOP);
    PAINTERS[id](ctx, (hex) => lit(hex, p));
  }
  return sheet.canvas;
}

/** Zeichnet die Wahrzeichen auf die Geländelinie. `unit` ist die Höhe eines Hauses in Pixeln. */
export function drawSights(ctx: Ctx, cam: Camera, world: World, p: Palette, unit: number): void {
  frame++;
  for (const { sight, x } of sightsBetween(world, cam.left - 900, cam.right + 900)) {
    const h = sight.size * unit;
    const sx = cam.sx(x);
    if (sx + h * HALF < 0 || sx - h * HALF > cam.width) continue;
    // Auf dem tieferen Ende des Hangs gegründet, damit nichts in der Luft hängt.
    const half = 30 * sight.size;
    const sy = cam.sy(Math.min(world.heightAt(x - half), world.heightAt(x), world.heightAt(x + half))) + 2 * cam.ui;
    ctx.drawImage(sheetOf(sight.id, h * (ctx.canvas.width / cam.width), p), sx - h * HALF, sy - h * TOP, h * 2 * HALF, h * (TOP + BELOW));
  }
  // Nur was zuletzt zu sehen war, behält sein Bild.
  for (const [id, sheet] of sheets) if (frame - sheet.used > 600) sheets.delete(id);
}
