import { hash } from '../core/random';
import { lit, type Palette } from './palette';

type Ctx = CanvasRenderingContext2D;
type Painter = (ctx: Ctx, color: (hex: string) => string) => void;

/** Alle Bilder stehen auf dem Ursprung, sind eine Einheit hoch und kommen von rechts oben ins Licht. */
function blob(ctx: Ctx, fill: string, circles: ReadonlyArray<readonly [number, number, number]>) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  for (const [x, y, r] of circles) {
    ctx.moveTo(x + r, -y);
    ctx.arc(x, -y, r, 0, Math.PI * 2);
  }
  ctx.fill();
}

function shape(ctx: Ctx, fill: string, points: ReadonlyArray<readonly [number, number]>) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, -y) : ctx.moveTo(x, -y)));
  ctx.closePath();
  ctx.fill();
}

function footShadow(ctx: Ctx, half: number) {
  ctx.fillStyle = 'rgba(16,30,30,0.22)';
  ctx.beginPath();
  ctx.ellipse(-half * 0.35, 0, half * 1.25, half * 0.3, 0, 0, Math.PI * 2);
  ctx.fill();
}

const fir = (dark: string, light: string, w: number): Painter => (ctx, c) => {
  footShadow(ctx, w * 0.8);
  shape(ctx, c('#4b3f33'), [[-0.025, 0], [0.025, 0], [0.025, 0.14], [-0.025, 0.14]]);
  const tiers = [[0.08, 1, 0.5], [0.34, 0.76, 0.75], [0.6, 0.5, 1]] as const;
  for (const [y, half, top] of tiers) shape(ctx, c(dark), [[-w * half, y], [0, y - 0.03], [w * half, y], [0, top]]);
  for (const [y, half, top] of tiers) shape(ctx, c(light), [[w * 0.12, y - 0.01], [w * half, y], [0, top]]);
};

const leafy = (dark: string, mid: string, light: string, s: number): Painter => (ctx, c) => {
  footShadow(ctx, 0.3);
  shape(ctx, c('#57483a'), [[-0.03, 0], [0.03, 0], [0.025, 0.3], [-0.025, 0.3]]);
  blob(ctx, c(dark), [[-0.17, 0.42, 0.2], [0.17, 0.42, 0.2], [0, 0.36, 0.2], [-0.1 * s, 0.68, 0.22], [0.1, 0.7, 0.22], [0, 0.8, 0.18]]);
  blob(ctx, c(mid), [[-0.08, 0.5, 0.16], [0.17, 0.47, 0.165], [-0.04 * s, 0.73, 0.17], [0.1, 0.74, 0.18]]);
  blob(ctx, c(light), [[0.2, 0.53, 0.09], [0.04 * s, 0.57, 0.08], [0.11, 0.81, 0.12]]);
};

const bush = (dark: string, light: string): Painter => (ctx, c) => {
  footShadow(ctx, 0.42);
  blob(ctx, c(dark), [[-0.28, 0.24, 0.24], [0.02, 0.36, 0.34], [0.32, 0.22, 0.22]]);
  blob(ctx, c(light), [[-0.2, 0.33, 0.14], [0.1, 0.46, 0.2], [0.36, 0.29, 0.12]]);
  ctx.clearRect(-1, 0.04, 2, 1);
};

/** Drei Flächen je Fels: Oberseite im Licht, Vorderseite, Schattenseite. */
const rock = (id: number, base: string, bright: string, dark: string, boulders: ReadonlyArray<readonly [number, number, number]>): Painter => (ctx, c) => {
  footShadow(ctx, 0.55);
  boulders.forEach(([x, w, h], n) => {
    const j = (i: number) => (hash(77, id * 64 + n * 16 + i, 1) - 0.5) * 0.16;
    const left = [x - w, 0] as const;
    const shoulder = [x - w * (0.92 + j(0)), h * (0.5 + j(1))] as const;
    const top0 = [x - w * (0.45 + j(2)), h * (0.92 + j(3))] as const;
    const top1 = [x + w * (0.25 + j(4)), h] as const;
    const brow = [x + w * (0.8 + j(5)), h * (0.66 + j(6))] as const;
    const right = [x + w, 0] as const;
    const inner0 = [x - w * (0.36 + j(7)), h * (0.6 + j(8))] as const;
    const inner1 = [x + w * (0.4 + j(9)), h * (0.56 + j(10))] as const;
    shape(ctx, c(base), [left, shoulder, top0, top1, brow, right]);
    shape(ctx, c(dark), [left, shoulder, top0, inner0, [x - w * 0.3, 0]]);
    shape(ctx, c(bright), [top0, top1, brow, inner1, inner0]);
  });
};

const tuft = (dark: string, light: string): Painter => (ctx, c) => {
  for (let i = 0; i < 7; i++) {
    const x = (i - 3) * 0.13;
    shape(ctx, c(i % 2 ? light : dark), [[x - 0.07, 0], [x + 0.07, 0], [x * 2 + 0.06, 0.55 + 0.4 * hash(78, i, 1)]]);
  }
};

const bale: Painter = (ctx, c) => {
  footShadow(ctx, 0.5);
  ctx.fillStyle = c('#c9a552');
  ctx.beginPath();
  ctx.roundRect(-0.6, -0.84, 1.1, 0.84, 0.3);
  ctx.fill();
  blob(ctx, c('#ecd083'), [[0.26, 0.43, 0.41]]);
  ctx.strokeStyle = c('#b48f42');
  ctx.lineWidth = 0.07;
  ctx.beginPath();
  ctx.arc(0.26, -0.43, 0.22, 0, Math.PI * 2);
  ctx.stroke();
};

const cow = (coat: string, spot: string): Painter => (ctx, c) => {
  footShadow(ctx, 0.5);
  ctx.fillStyle = c('#4a3b34');
  for (const x of [-0.46, -0.26, 0.2, 0.38]) ctx.fillRect(x, -0.4, 0.1, 0.4);
  ctx.fillStyle = c(coat);
  ctx.beginPath();
  ctx.roundRect(-0.56, -0.86, 1.08, 0.56, 0.18);
  ctx.roundRect(0.4, -0.98, 0.42, 0.32, 0.1);
  ctx.fill();
  blob(ctx, c(spot), [[-0.2, 0.62, 0.17], [0.2, 0.7, 0.12]]);
};

/** Kiefer: hoher rötlicher Stamm, flache Krone. */
const pine = (dark: string, light: string, lean: number): Painter => (ctx, c) => {
  footShadow(ctx, 0.24);
  shape(ctx, c('#8a5a3e'), [[-0.032, 0], [0.032, 0], [0.018 + lean, 0.7], [-0.018 + lean, 0.7]]);
  shape(ctx, c('#b0744c'), [[0.006, 0], [0.032, 0], [0.018 + lean, 0.7], [0.002 + lean, 0.7]]);
  blob(ctx, c(dark), [[-0.17 + lean, 0.66, 0.13], [0.15 + lean, 0.7, 0.14], [lean, 0.8, 0.17], [-0.09 + lean, 0.86, 0.11]]);
  blob(ctx, c(light), [[0.18 + lean, 0.74, 0.08], [0.05 + lean, 0.88, 0.1], [-0.12 + lean, 0.72, 0.06]]);
};

const birch = (s: number): Painter => (ctx, c) => {
  footShadow(ctx, 0.22);
  shape(ctx, c('#eceae2'), [[-0.026, 0], [0.026, 0], [0.012, 0.7], [-0.012, 0.7]]);
  ctx.fillStyle = c('#4a4640');
  for (const y of [0.1, 0.2, 0.33]) ctx.fillRect(-0.024, -y, 0.03, 0.018);
  blob(ctx, c('#6f9a48'), [[-0.12 * s, 0.5, 0.13], [0.1 * s, 0.6, 0.15], [-0.05 * s, 0.76, 0.14], [0.04, 0.88, 0.1]]);
  blob(ctx, c('#a3c766'), [[0.14 * s, 0.63, 0.08], [0.02, 0.8, 0.08], [0.06, 0.9, 0.06], [-0.08 * s, 0.53, 0.06]]);
};

/** Wacholder, schmal wie eine Säule */
const juniper = (w: number): Painter => (ctx, c) => {
  footShadow(ctx, w);
  const body = (half: number, shift: number) => [[shift - half * 0.7, 0], [shift - half, 0.35], [shift - half * 0.6, 0.75], [shift, 1], [shift + half * 0.65, 0.72], [shift + half, 0.3], [shift + half * 0.7, 0]] as const;
  shape(ctx, c('#34543f'), body(w, 0));
  shape(ctx, c('#557a55'), body(w * 0.48, w * 0.4));
};

const heather = (dark: string, light: string): Painter => (ctx, c) => {
  blob(ctx, c(dark), [[-0.5, 0.16, 0.24], [0, 0.26, 0.34], [0.5, 0.15, 0.23]]);
  blob(ctx, c(light), [[-0.38, 0.28, 0.13], [0.12, 0.44, 0.18], [0.56, 0.23, 0.11]]);
};

const sheep: Painter = (ctx, c) => {
  footShadow(ctx, 0.42);
  ctx.fillStyle = c('#2f2b2a');
  for (const x of [-0.28, -0.1, 0.12, 0.26]) ctx.fillRect(x, -0.32, 0.07, 0.32);
  blob(ctx, c('#b9b3a6'), [[-0.22, 0.48, 0.23], [0.05, 0.52, 0.27], [0.25, 0.47, 0.2]]);
  blob(ctx, c('#dcd7ca'), [[-0.12, 0.6, 0.13], [0.16, 0.62, 0.13]]);
  blob(ctx, c('#2f2b2a'), [[0.48, 0.62, 0.13]]);
};

const windmill: Painter = (ctx, c) => {
  footShadow(ctx, 0.24);
  shape(ctx, c('#a9553f'), [[-0.17, 0], [0.17, 0], [0.15, 0.2], [-0.15, 0.2]]);
  shape(ctx, c('#6d5a48'), [[-0.15, 0.2], [0.15, 0.2], [0.085, 0.62], [-0.085, 0.62]]);
  shape(ctx, c('#8d775e'), [[0.02, 0.2], [0.15, 0.2], [0.085, 0.62], [0.02, 0.62]]);
  blob(ctx, c('#4d4139'), [[0, 0.63, 0.09]]);
  ctx.strokeStyle = c('#f1ece0');
  ctx.lineWidth = 0.05;
  ctx.beginPath();
  for (const a of [0.5, 0.5 + Math.PI / 2]) {
    ctx.moveTo(-Math.cos(a) * 0.36, -0.63 - Math.sin(a) * 0.36);
    ctx.lineTo(Math.cos(a) * 0.36, -0.63 + Math.sin(a) * 0.36);
  }
  ctx.stroke();
};

/** Radarkuppel der Wasserkuppe */
const radome: Painter = (ctx, c) => {
  footShadow(ctx, 0.4);
  shape(ctx, c('#c9c4b6'), [[-0.3, 0], [0.3, 0], [0.3, 0.3], [-0.3, 0.3]]);
  shape(ctx, c('#9d988c'), [[-0.3, 0], [-0.1, 0], [-0.1, 0.3], [-0.3, 0.3]]);
  blob(ctx, c('#c3ccd2'), [[0, 0.62, 0.36]]);
  blob(ctx, c('#f7f8f5'), [[0.06, 0.66, 0.29]]);
  ctx.strokeStyle = c('#a9b4bb');
  ctx.lineWidth = 0.014;
  ctx.beginPath();
  for (const w of [0.12, 0.27]) {
    ctx.moveTo(w, -0.62);
    ctx.ellipse(0, -0.62, w, 0.355, 0, 0, Math.PI * 2);
  }
  for (const y of [0.45, 0.62, 0.79]) {
    const half = Math.sqrt(0.36 ** 2 - (y - 0.62) ** 2);
    ctx.moveTo(-half, -y);
    ctx.lineTo(half, -y);
  }
  ctx.stroke();
};

const cross: Painter = (ctx, c) => {
  shape(ctx, c('#8b8a85'), [[-0.2, 0], [0.2, 0], [0.09, 0.12], [-0.09, 0.12]]);
  shape(ctx, c('#5b4331'), [[-0.035, 0.08], [0.035, 0.08], [0.035, 1], [-0.035, 1]]);
  shape(ctx, c('#5b4331'), [[-0.24, 0.68], [0.24, 0.68], [0.24, 0.75], [-0.24, 0.75]]);
};

/** Rot-weißer Leuchtturm */
const lighthouse: Painter = (ctx, c) => {
  footShadow(ctx, 0.16);
  const half = (y: number) => 0.1 - 0.042 * (y / 0.8);
  for (let n = 0; n < 5; n++) {
    const a = n * 0.16;
    const b = a + 0.16;
    shape(ctx, c(n % 2 ? '#f4f0e6' : '#c9443a'), [[-half(a), a], [half(a), a], [half(b), b], [-half(b), b]]);
  }
  shape(ctx, 'rgba(30,40,60,0.25)', [[-half(0), 0], [-0.03, 0], [-0.018, 0.8], [-half(0.8), 0.8]]);
  shape(ctx, c('#3b4148'), [[-0.09, 0.8], [0.09, 0.8], [0.09, 0.825], [-0.09, 0.825]]);
  shape(ctx, c('#ffe9a8'), [[-0.045, 0.825], [0.045, 0.825], [0.045, 0.91], [-0.045, 0.91]]);
  shape(ctx, c('#8f342d'), [[-0.065, 0.91], [0.065, 0.91], [0, 1]]);
};

/** Hermannsdenkmal: Kuppelbau, darauf die Figur mit erhobenem Schwert */
const hermann: Painter = (ctx, c) => {
  footShadow(ctx, 0.22);
  shape(ctx, c('#b9ad93'), [[-0.2, 0], [0.2, 0], [0.2, 0.06], [-0.2, 0.06]]);
  shape(ctx, c('#a79b82'), [[-0.15, 0.06], [0.15, 0.06], [0.15, 0.38], [-0.15, 0.38]]);
  shape(ctx, c('#cbbfa5'), [[0.02, 0.06], [0.15, 0.06], [0.15, 0.38], [0.02, 0.38]]);
  ctx.fillStyle = c('#6f6656');
  for (const x of [-0.11, -0.03, 0.06]) ctx.fillRect(x, -0.32, 0.045, 0.22);
  shape(ctx, c('#b9ad93'), [[-0.17, 0.38], [0.17, 0.38], [0.17, 0.42], [-0.17, 0.42]]);
  blob(ctx, c('#8fa89a'), [[0, 0.44, 0.12]]);
  shape(ctx, c('#5f8f80'), [[-0.055, 0.52], [0.055, 0.52], [0.045, 0.78], [-0.045, 0.78]]);
  blob(ctx, c('#5f8f80'), [[0, 0.82, 0.04]]);
  shape(ctx, c('#5f8f80'), [[0.02, 0.72], [0.05, 0.76], [0.12, 0.88], [0.09, 0.89]]);
  shape(ctx, c('#7fae9e'), [[0.095, 0.86], [0.115, 0.86], [0.12, 1], [0.1, 1]]);
};

/** Burg mit Türmen wie auf dem Hohenzollern */
const castle: Painter = (ctx, c) => {
  footShadow(ctx, 0.45);
  shape(ctx, c('#b3a78f'), [[-0.46, 0], [0.46, 0], [0.42, 0.22], [-0.42, 0.22]]);
  shape(ctx, c('#d2c6ac'), [[-0.3, 0.22], [0.3, 0.22], [0.3, 0.42], [-0.3, 0.42]]);
  shape(ctx, c('#68737f'), [[-0.32, 0.42], [0.32, 0.42], [0.22, 0.54], [-0.22, 0.54]]);
  for (const [x, w, h] of [[-0.36, 0.055, 0.56], [-0.14, 0.05, 0.72], [0.12, 0.06, 0.8], [0.36, 0.055, 0.5]] as const) {
    shape(ctx, c('#dcd1b8'), [[x - w, 0.1], [x + w, 0.1], [x + w, h], [x - w, h]]);
    shape(ctx, c('#a99d86'), [[x - w, 0.1], [x - w * 0.2, 0.1], [x - w * 0.2, h], [x - w, h]]);
    shape(ctx, c('#566270'), [[x - w * 1.3, h], [x + w * 1.3, h], [x, h + 0.2]]);
  }
  ctx.fillStyle = c('#5a5348');
  for (const x of [-0.24, -0.04, 0.2, 0.25]) ctx.fillRect(x, -0.35, 0.025, 0.06);
};

/** Flache Festung auf dem Tafelberg */
const fortress: Painter = (ctx, c) => {
  footShadow(ctx, 0.75);
  shape(ctx, c('#b99b6c'), [[-0.8, 0], [0.8, 0], [0.78, 0.26], [-0.78, 0.26]]);
  shape(ctx, c('#d6bd90'), [[-0.1, 0], [0.8, 0], [0.78, 0.26], [-0.1, 0.26]]);
  for (const [x, w, h] of [[-0.55, 0.16, 0.5], [0.02, 0.2, 0.58], [0.52, 0.14, 0.46]] as const) {
    shape(ctx, c('#eee2c8'), [[x - w, 0.26], [x + w, 0.26], [x + w, h], [x - w, h]]);
    shape(ctx, c('#a2523f'), [[x - w * 1.15, h], [x + w * 1.15, h], [x + w * 0.7, h + 0.16], [x - w * 0.7, h + 0.16]]);
  }
  shape(ctx, c('#e4d5b5'), [[0.24, 0.26], [0.32, 0.26], [0.32, 0.78], [0.24, 0.78]]);
  shape(ctx, c('#59656f'), [[0.22, 0.78], [0.34, 0.78], [0.28, 1]]);
};

const sail = (hull: string, tint: string): Painter => (ctx, c) => {
  shape(ctx, 'rgba(255,255,255,0.35)', [[-0.42, -0.02], [0.42, -0.02], [0.34, 0.02], [-0.34, 0.02]]);
  shape(ctx, c(hull), [[-0.3, 0.02], [0.28, 0.02], [0.38, 0.14], [-0.34, 0.14]]);
  shape(ctx, c('#6d5a48'), [[-0.012, 0.14], [0.012, 0.14], [0.012, 1], [-0.012, 1]]);
  shape(ctx, c('#fbfaf4'), [[-0.03, 0.2], [-0.03, 0.98], [-0.34, 0.24]]);
  shape(ctx, c(tint), [[0.03, 0.2], [0.03, 0.86], [0.32, 0.2]]);
};

const reed: Painter = (ctx, c) => {
  ctx.lineWidth = 0.05;
  for (let i = 0; i < 9; i++) {
    ctx.strokeStyle = c(i % 2 ? '#7f9a4c' : '#a5ad5e');
    ctx.beginPath();
    ctx.moveTo(-0.4 + i * 0.1, 0);
    ctx.lineTo(-0.44 + i * 0.11, -0.6 - 0.4 * hash(9, i, 3));
    ctx.stroke();
  }
};

const PAINTERS = {
  fir0: fir('#28503a', '#3c6d47', 0.24),
  fir1: fir('#2d5a3c', '#487a4c', 0.27),
  fir2: fir('#234836', '#35633f', 0.21),
  leaf0: leafy('#35653c', '#4b8147', '#6a9c55', 1),
  leaf1: leafy('#44703a', '#618d46', '#83ab57', -1),
  leaf2: leafy('#2f5c3d', '#427548', '#5a8d52', 0.4),
  bush0: bush('#3d6b3b', '#5f9049'),
  bush1: bush('#4c7a3e', '#78a552'),
  rock0: rock(0, '#9b9a8f', '#bebcae', '#7d7e79', [[-0.34, 0.34, 0.5], [0.16, 0.52, 0.95]]),
  rock1: rock(1, '#918f86', '#b3b1a4', '#73736f', [[0.05, 0.78, 0.68]]),
  rock2: rock(2, '#a29d90', '#c6c1b1', '#827f77', [[-0.1, 0.5, 0.8], [0.46, 0.3, 0.4], [-0.52, 0.22, 0.3]]),
  tuft0: tuft('#55753f', '#86a659'),
  tuft1: tuft('#6d8545', '#a9b968'),
  bale,
  pine0: pine('#35583f', '#55794f', 0.03),
  pine1: pine('#3c6145', '#628655', -0.03),
  pine2: pine('#2f5039', '#4a6e49', 0),
  birch0: birch(1),
  birch1: birch(-1),
  juniper0: juniper(0.17),
  juniper1: juniper(0.24),
  heather0: heather('#8d5c92', '#c08ac0'),
  heather1: heather('#7c5587', '#ab76b2'),
  sheep,
  windmill,
  radome,
  lighthouse,
  hermann,
  castle,
  fortress,
  sail0: sail('#34506e', '#e9e4d6'),
  sail1: sail('#a8432f', '#d9573f'),
  reed,
  cross,
  cow0: cow('#f4efe6', '#54433b'),
  cow1: cow('#a86b42', '#8d5534'),
} satisfies Record<string, Painter>;

export type Sprite = keyof typeof PAINTERS;

const NAMES = Object.keys(PAINTERS) as Sprite[];
const CELL = new Map(NAMES.map((name, i) => [name, i]));
const COLUMNS = 4;
/** Anteil der Zelle, den eine Einheit einnimmt, und wo der Boden liegt */
const UNIT = 0.56;
const FLOOR = 0.86;

let sheet: HTMLCanvasElement | null = null;
let sheetKey = '';
let cell = 0;

/** Malt alle Bilder neu, sobald sich Licht oder Vergrößerung merklich geändert haben. */
export function prepareDecor(p: Palette, pixels: number): void {
  const size = Math.max(24, Math.ceil((pixels * 1.25) / UNIT / 16) * 16);
  const key = `${size}:${Math.round(p.tintAmount * 90)}:${p.tint.map((v) => v >> 3)}`;
  if (key === sheetKey) return;
  sheetKey = key;
  cell = size;
  sheet ??= document.createElement('canvas');
  sheet.width = size * COLUMNS;
  sheet.height = size * Math.ceil(NAMES.length / COLUMNS);
  const ctx = sheet.getContext('2d')!;
  NAMES.forEach((name, i) => {
    ctx.save();
    ctx.beginPath();
    ctx.rect((i % COLUMNS) * size + 1, Math.floor(i / COLUMNS) * size + 1, size - 2, size - 2);
    ctx.clip();
    ctx.setTransform(size * UNIT, 0, 0, size * UNIT, ((i % COLUMNS) + 0.5) * size, (Math.floor(i / COLUMNS) + FLOOR) * size);
    PAINTERS[name](ctx, (hex) => lit(hex, p));
    ctx.restore();
  });
}

/** Zeichnet ein Bild mit der Höhe `h` auf den Punkt (x, y). */
export function drawDecor(ctx: Ctx, name: Sprite, x: number, y: number, h: number): void {
  const i = CELL.get(name)!;
  const s = h / UNIT;
  ctx.drawImage(sheet!, (i % COLUMNS) * cell, Math.floor(i / COLUMNS) * cell, cell, cell, x - s / 2, y - s * FLOOR, s, s);
}

let halo: HTMLCanvasElement | null = null;
/** Lichtschein um Lampen und Fenster, viel billiger als shadowBlur. */
export function drawGlow(ctx: Ctx, x: number, y: number, r: number, alpha: number): void {
  if (!halo) {
    halo = document.createElement('canvas');
    halo.width = halo.height = 64;
    const c = halo.getContext('2d')!;
    const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,214,130,0.9)');
    g.addColorStop(0.3, 'rgba(255,196,100,0.35)');
    g.addColorStop(1, 'rgba(255,180,80,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, 64, 64);
  }
  ctx.globalAlpha = alpha;
  ctx.drawImage(halo, x - r, y - r, r * 2, r * 2);
  ctx.globalAlpha = 1;
}
