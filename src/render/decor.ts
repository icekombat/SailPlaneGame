import { smoothstep } from '../core/math';
import { hash } from '../core/random';
import { lowSun } from './paint';
import { REGION_BOUNDS, REGION_PAINTERS } from './decor-regions';
import { lit, type Palette } from './palette';
import { season } from './season';

type Ctx = CanvasRenderingContext2D;
export type Painter = (ctx: Ctx, color: (hex: string) => string) => void;

/** Alle Bilder stehen auf dem Ursprung, sind eine Einheit hoch und kommen von rechts oben ins Licht. */
export function blob(ctx: Ctx, fill: string, circles: ReadonlyArray<readonly [number, number, number]>) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  for (const [x, y, r] of circles) {
    ctx.moveTo(x + r, -y);
    ctx.arc(x, -y, r, 0, Math.PI * 2);
  }
  ctx.fill();
}

export function shape(ctx: Ctx, fill: string, points: ReadonlyArray<readonly [number, number]>) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, -y) : ctx.moveTo(x, -y)));
  ctx.closePath();
  ctx.fill();
}

export function footShadow(ctx: Ctx, half: number) {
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

/** Vom Borkenkäfer kahl gefressene Fichte */
const snag: Painter = (ctx, c) => {
  footShadow(ctx, 0.12);
  shape(ctx, c('#8d857b'), [[-0.03, 0], [0.03, 0], [0.006, 1], [-0.006, 1]]);
  ctx.strokeStyle = c('#a39b90');
  ctx.lineWidth = 0.02;
  ctx.beginPath();
  for (let i = 0; i < 9; i++) {
    const y = 0.24 + i * 0.08;
    const half = (0.19 - i * 0.018) * (0.6 + 0.7 * hash(79, i, 1));
    ctx.moveTo(-half, -y + 0.05);
    ctx.lineTo(0, -y - 0.02);
    ctx.lineTo(half * 0.9, -y + 0.05);
  }
  ctx.stroke();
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

const cross: Painter = (ctx, c) => {
  shape(ctx, c('#8b8a85'), [[-0.2, 0], [0.2, 0], [0.09, 0.12], [-0.09, 0.12]]);
  shape(ctx, c('#5b4331'), [[-0.035, 0.08], [0.035, 0.08], [0.035, 1], [-0.035, 1]]);
  shape(ctx, c('#5b4331'), [[-0.24, 0.68], [0.24, 0.68], [0.24, 0.75], [-0.24, 0.75]]);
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

/** Breite Krone aus vielen Laubballen, so wie freistehende Hofeichen wachsen */
const crown = (ctx: Ctx, c: (hex: string) => string, id: number, x: number, y: number, rx: number, ry: number, tones: readonly [string, string, string]) => {
  const balls = (share: number, size: number, dx: number, dy: number, fill: string, channel: number) => {
    const list: Array<readonly [number, number, number]> = [];
    const count = Math.round(15 * share);
    for (let i = 0; i < count; i++) {
      const a = i * 2.4 + id;
      const out = Math.sqrt((i + 0.5) / count) * (0.82 + 0.3 * hash(83, id * 64 + i, channel));
      list.push([x + dx + Math.cos(a) * rx * out * 0.82, y + dy + Math.sin(a) * ry * out * 0.82, size * (0.8 + 0.45 * hash(84, id * 64 + i, channel))]);
    }
    blob(ctx, c(fill), list);
  };
  blob(ctx, c(tones[0]), [[x, y, Math.min(rx, ry) * 0.8]]);
  balls(1, rx * 0.34, 0, 0, tones[0], 1);
  balls(0.8, rx * 0.27, rx * 0.1, ry * 0.12, tones[1], 2);
  balls(0.5, rx * 0.15, rx * 0.24, ry * 0.3, tones[2], 3);
};

const oak = (id: number, tones: readonly [string, string, string]): Painter => (ctx, c) => {
  footShadow(ctx, 0.4);
  shape(ctx, c('#574535'), [[-0.07, 0], [0.07, 0], [0.04, 0.2], [0.17, 0.46], [0.11, 0.47], [0.01, 0.32], [-0.14, 0.45], [-0.18, 0.43], [-0.04, 0.22]]);
  crown(ctx, c, id, 0, 0.62, 0.45, 0.36, tones);
};

const poplar: Painter = (ctx, c) => {
  footShadow(ctx, 0.18);
  shape(ctx, c('#57483a'), [[-0.025, 0], [0.025, 0], [0.02, 0.2], [-0.02, 0.2]]);
  crown(ctx, c, 7, 0, 0.58, 0.17, 0.43, ['#335e3a', '#4a7944', '#6f9b52']);
};

/** Drei Bäume dicht beieinander */
const grove = (tones: readonly [string, string, string]): Painter => (ctx, c) => {
  footShadow(ctx, 0.55);
  crown(ctx, c, 11, -0.34, 0.4, 0.3, 0.3, [tones[0], tones[0], tones[1]]);
  crown(ctx, c, 12, 0.33, 0.38, 0.3, 0.3, tones);
  crown(ctx, c, 13, 0.02, 0.6, 0.34, 0.38, tones);
};

/** Besenginster mit gelben Blüten */
const broom: Painter = (ctx, c) => {
  footShadow(ctx, 0.4);
  crown(ctx, c, 21, 0, 0.34, 0.45, 0.34, ['#4c6a34', '#6f8c3e', '#d9bc3a']);
};

/** Alte, schiefe Heidekiefer */
const crook: Painter = (ctx, c) => {
  footShadow(ctx, 0.35);
  shape(ctx, c('#7a513a'), [[-0.05, 0], [0.05, 0], [0.06, 0.3], [0.2, 0.62], [0.14, 0.62], [0.0, 0.36], [-0.2, 0.6], [-0.24, 0.57], [-0.03, 0.26]]);
  crown(ctx, c, 31, 0.2, 0.72, 0.28, 0.17, ['#2f5039', '#456b47', '#668a55']);
  crown(ctx, c, 32, -0.23, 0.67, 0.24, 0.14, ['#2f5039', '#456b47', '#668a55']);
  crown(ctx, c, 33, -0.02, 0.86, 0.22, 0.14, ['#35583f', '#4f7550', '#739660']);
};

/** Zwei Birkenstämme aus einer Wurzel */
const clump: Painter = (ctx, c) => {
  footShadow(ctx, 0.32);
  for (const [x, lean] of [[-0.06, -0.12], [0.05, 0.13]] as const) {
    shape(ctx, c('#eceae2'), [[x - 0.022, 0], [x + 0.022, 0], [x + lean + 0.01, 0.7], [x + lean - 0.01, 0.7]]);
    ctx.fillStyle = c('#4a4640');
    for (const y of [0.11, 0.24, 0.38]) ctx.fillRect(x + lean * y * 1.3 - 0.022, -y, 0.026, 0.018);
  }
  crown(ctx, c, 41, -0.19, 0.67, 0.2, 0.24, ['#64904a', '#7fa954', '#b1cd72']);
  crown(ctx, c, 42, 0.19, 0.74, 0.19, 0.25, ['#64904a', '#7fa954', '#b1cd72']);
};

/** Wacholder dicht beisammen, jeder anders hoch */
const junipers: Painter = (ctx, c) => {
  footShadow(ctx, 0.5);
  for (const [x, h, w] of [[-0.3, 0.62, 0.15], [0.3, 0.74, 0.14], [0.02, 1, 0.17], [-0.11, 0.4, 0.14], [0.19, 0.34, 0.13]] as const) {
    const body = (half: number, shift: number) => [[x + shift - half * 0.7, 0], [x + shift - half, 0.35 * h], [x + shift - half * 0.55, 0.76 * h], [x + shift, h], [x + shift + half * 0.65, 0.72 * h], [x + shift + half, 0.3 * h], [x + shift + half * 0.7, 0]] as const;
    shape(ctx, c('#304f3c'), body(w, 0));
    shape(ctx, c('#52764f'), body(w * 0.5, w * 0.35));
  }
};

/** Findling: rund geschliffen, mit Flechten */
const boulder: Painter = (ctx, c) => {
  footShadow(ctx, 0.75);
  const dome = (fill: string, x: number, w: number, h: number) => {
    ctx.fillStyle = c(fill);
    ctx.beginPath();
    ctx.moveTo(x - w, 0);
    ctx.bezierCurveTo(x - w * 1.02, -h * 0.95, x - w * 0.35, -h * 1.12, x + w * 0.15, -h);
    ctx.bezierCurveTo(x + w * 0.85, -h * 0.82, x + w * 1.05, -h * 0.4, x + w, 0);
    ctx.fill();
  };
  dome('#7c7d78', 0, 0.68, 0.78);
  dome('#a3a298', 0.12, 0.5, 0.7);
  dome('#c2bfb1', 0.2, 0.26, 0.6);
  blob(ctx, c('#8e9672'), [[-0.3, 0.52, 0.07], [-0.2, 0.58, 0.05], [0.34, 0.34, 0.05]]);
};

/** Bienenzaun: Strohkörbe unter einem langen Dach, wie in der Heide üblich */
const hives: Painter = (ctx, c) => {
  footShadow(ctx, 0.85);
  shape(ctx, c('#4a3a2e'), [[-0.9, 0], [0.9, 0], [0.9, 0.62], [-0.9, 0.62]]);
  for (let i = 0; i < 5; i++) {
    const x = -0.68 + i * 0.34;
    ctx.fillStyle = c('#d4a945');
    ctx.beginPath();
    ctx.arc(x, -0.14, 0.14, Math.PI, 0);
    ctx.lineTo(x + 0.14, 0);
    ctx.lineTo(x - 0.14, 0);
    ctx.fill();
    ctx.fillStyle = c('#a37c2c');
    ctx.fillRect(x - 0.14, -0.13, 0.28, 0.025);
    ctx.fillRect(x - 0.12, -0.21, 0.24, 0.022);
    ctx.fillStyle = c('#3c2f22');
    ctx.fillRect(x - 0.025, -0.07, 0.05, 0.05);
  }
  shape(ctx, c('#8c7a56'), [[-1.02, 0.56], [1.02, 0.56], [0.8, 0.98], [-0.8, 0.98]]);
  shape(ctx, c('#a89364'), [[0.1, 0.56], [1.02, 0.56], [0.8, 0.98], [0.1, 0.98]]);
};

/** Schnucke beim Grasen, den Kopf am Boden */
const grazing: Painter = (ctx, c) => {
  footShadow(ctx, 0.42);
  ctx.fillStyle = c('#2f2b2a');
  for (const x of [-0.28, -0.1, 0.12, 0.26]) ctx.fillRect(x, -0.3, 0.07, 0.3);
  blob(ctx, c('#b0aa9d'), [[-0.22, 0.46, 0.22], [0.05, 0.5, 0.26], [0.24, 0.42, 0.19]]);
  blob(ctx, c('#d5d0c3'), [[-0.12, 0.58, 0.12], [0.16, 0.55, 0.12]]);
  blob(ctx, c('#2f2b2a'), [[0.47, 0.22, 0.12], [0.4, 0.34, 0.08]]);
};

/** Weicher Schatten, vom Fußpunkt aus nach links. Er liegt im selben Bogen wie die Bilder, das zeichnet sich schneller. */
const shade: Painter = (ctx) => {
  ctx.save();
  ctx.scale(0.86, 0.2);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  g.addColorStop(0, 'rgba(14,28,52,0.4)');
  g.addColorStop(0.55, 'rgba(14,28,52,0.26)');
  g.addColorStop(1, 'rgba(14,28,52,0)');
  ctx.fillStyle = g;
  ctx.fillRect(-1, -1, 2, 2);
  ctx.restore();
};

const PAINTERS = {
  ...REGION_PAINTERS,
  shade,
  oak0: oak(1, ['#31593a', '#4a7a42', '#72a052']),
  oak1: oak(2, ['#3d6236', '#5d8540', '#8bae55']),
  poplar,
  grove0: grove(['#35653c', '#4b8147', '#74a456']),
  broom,
  crook,
  birch2: clump,
  juniper2: junipers,
  boulder,
  hives,
  sheep2: grazing,
  fir0: fir('#28503a', '#3c6d47', 0.24),
  fir1: fir('#2d5a3c', '#487a4c', 0.27),
  fir2: fir('#234836', '#35633f', 0.21),
  snag,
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
  sail0: sail('#34506e', '#e9e4d6'),
  sail1: sail('#a8432f', '#d9573f'),
  reed,
  cross,
  cow0: cow('#f4efe6', '#54433b'),
  cow1: cow('#a86b42', '#8d5534'),
} satisfies Record<string, Painter>;

export type Sprite = keyof typeof PAINTERS;

/**
 * Kasten um das gemalte Bild: links, oben, rechts, unten in Einheiten. Leere Fläche zu übertragen
 * kostet genauso viel wie volle. Wer hier fehlt, bekommt die ganze Zelle.
 */
const BOUNDS: Partial<Record<Sprite, readonly [number, number, number, number]>> = {
  ...REGION_BOUNDS,
  fir0: [-0.33, -1.02, 0.26, 0.08], fir1: [-0.37, -1.02, 0.29, 0.08], fir2: [-0.29, -1.02, 0.23, 0.07],
  leaf0: [-0.5, -1, 0.39, 0.11], leaf1: [-0.5, -1, 0.39, 0.11], leaf2: [-0.5, -1, 0.39, 0.11],
  bush0: [-0.7, -0.72, 0.56, 0.06], bush1: [-0.7, -0.72, 0.56, 0.06],
  pine0: [-0.4, -1, 0.34, 0.09], pine1: [-0.4, -1, 0.28, 0.09], pine2: [-0.4, -1, 0.31, 0.09],
  birch0: [-0.37, -1, 0.27, 0.09], birch1: [-0.37, -1, 0.27, 0.09],
  juniper0: [-0.29, -1.02, 0.19, 0.07], juniper1: [-0.4, -1.02, 0.26, 0.09],
  heather0: [-0.76, -0.64, 0.75, 0.1], heather1: [-0.76, -0.64, 0.75, 0.1],
  shade: [-0.88, -0.2, 0.88, 0.2],
  oak0: [-0.62, -1.08, 0.55, 0.14], oak1: [-0.62, -1.08, 0.55, 0.14], poplar: [-0.3, -1.08, 0.24, 0.07],
  grove0: [-0.89, -1.08, 0.72, 0.18], broom: [-0.65, -0.82, 0.6, 0.13], crook: [-0.56, -1.04, 0.54, 0.12],
  birch2: [-0.47, -1.04, 0.45, 0.12], juniper2: [-0.82, -1.02, 0.5, 0.17], boulder: [-1.2, -0.9, 0.72, 0.25], hives: [-1.38, -1, 1.04, 0.28],
  sheep2: [-0.7, -0.8, 0.62, 0.14],
  tuft0: [-0.74, -0.91, 0.86, 0.02], tuft1: [-0.74, -0.91, 0.86, 0.02],
  reed: [-0.49, -1.01, 0.49, 0.02], cross: [-0.26, -1.02, 0.26, 0.02],
  sail0: [-0.44, -1.02, 0.44, 0.04], sail1: [-0.44, -1.02, 0.44, 0.04],
};

const NAMES = Object.keys(PAINTERS) as Sprite[];
const COLUMNS = 8;
/** Anteil der Zelle, den eine Einheit einnimmt, und wo der Boden liegt */
const UNIT = 0.56;
const FLOOR = 0.86;
/** So viele Bilder werden je Bild des Spiels nachgemalt, wenn sich das Licht ändert. */
const PER_FRAME = 4;

/** Ausschnitt im Bogen in Pixeln und seine Lage zum Fußpunkt in Einheiten */
interface Cut {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

interface Sheet {
  canvas: HTMLCanvasElement;
  key: string;
  cell: number;
  cuts: Record<string, Cut>;
  /** So viele Bilder sind schon gemalt */
  done: number;
  tint: number;
  season: string;
}

const newSheet = (): Sheet => ({ canvas: document.createElement('canvas'), key: '', cell: 0, cuts: {}, done: 0, tint: 0, season: '' });
/** Aus dem vorderen Bogen wird gezeichnet, der hintere entsteht nebenbei. */
let front: Sheet | null = null;
let back: Sheet | null = null;

function begin(sheet: Sheet, key: string, cell: number, p: Palette): void {
  sheet.key = key;
  sheet.tint = p.tintAmount;
  sheet.season = season();
  sheet.done = 0;
  sheet.canvas.width = cell * COLUMNS;
  sheet.canvas.height = cell * Math.ceil(NAMES.length / COLUMNS);
  if (sheet.cell === cell) return;
  sheet.cell = cell;
  const unit = cell * UNIT;
  NAMES.forEach((name, i) => {
    const [l, t, r, b] = BOUNDS[name] ?? [-0.5 / UNIT, -FLOOR / UNIT, 0.5 / UNIT, (1 - FLOOR) / UNIT];
    const left = Math.max(0, Math.floor(cell / 2 + l * unit));
    const top = Math.max(0, Math.floor(cell * FLOOR + t * unit));
    const sw = Math.min(cell, Math.ceil(cell / 2 + r * unit)) - left;
    const sh = Math.min(cell, Math.ceil(cell * FLOOR + b * unit)) - top;
    sheet.cuts[name] = {
      sx: (i % COLUMNS) * cell + left, sy: Math.floor(i / COLUMNS) * cell + top, sw, sh,
      x: (left - cell / 2) / unit, y: (top - cell * FLOOR) / unit, w: sw / unit, h: sh / unit,
    };
  });
}

function paintNext(sheet: Sheet, count: number, p: Palette): void {
  const ctx = sheet.canvas.getContext('2d')!;
  const { cell } = sheet;
  for (const end = Math.min(NAMES.length, sheet.done + count); sheet.done < end; sheet.done++) {
    const column = sheet.done % COLUMNS;
    const row = Math.floor(sheet.done / COLUMNS);
    ctx.save();
    ctx.beginPath();
    ctx.rect(column * cell + 1, row * cell + 1, cell - 2, cell - 2);
    ctx.clip();
    ctx.setTransform(cell * UNIT, 0, 0, cell * UNIT, (column + 0.5) * cell, (row + FLOOR) * cell);
    PAINTERS[NAMES[sheet.done]](ctx, (hex) => lit(hex, p));
    // Schatten fängt kein Streiflicht.
    if (NAMES[sheet.done] !== 'shade') light(ctx, p);
    ctx.restore();
  }
}

/** Streiflicht von rechts und kühler Schatten links, abends deutlich wärmer */
function light(ctx: Ctx, p: Palette): void {
  const low = lowSun(p);
  const night = smoothstep(0.42, 0.62, p.tintAmount);
  ctx.globalCompositeOperation = 'source-atop';
  const g = ctx.createLinearGradient(-0.4, 0, 0.45, -0.3);
  g.addColorStop(0, `rgba(22,34,84,${0.16 + 0.14 * low})`);
  g.addColorStop(0.55, 'rgba(22,34,84,0)');
  g.addColorStop(0.62, 'rgba(255,190,90,0)');
  g.addColorStop(1, `rgba(255,${Math.round(214 - 70 * low)},${Math.round(130 - 60 * low)},${(0.16 + 0.36 * low) * (1 - 0.75 * night)})`);
  ctx.fillStyle = g;
  ctx.fillRect(-1.2, -1.2, 2.4, 1.4);
}

/** Malt alle Bilder neu, sobald sich Licht oder Vergrößerung merklich geändert haben. */
export function prepareDecor(p: Palette, pixels: number): void {
  const cell = Math.max(24, Math.ceil((pixels * 1.25) / UNIT / 16) * 16);
  const key = `${season()}:${cell}:${Math.round(p.tintAmount * 90)}:${p.tint.map((v) => v >> 3)}`;
  if (!front || front.season !== season() || cell > front.cell * 1.5 || cell < front.cell / 1.5 || Math.abs(front.tint - p.tintAmount) > 0.06) {
    // Beim ersten Mal, nach einem Sprung des Fensters oder der Tageszeit gibt es nichts Brauchbares.
    if (back) back.done = 0;
    front ??= newSheet();
    begin(front, key, cell, p);
    paintNext(front, NAMES.length, p);
    return;
  }
  const busy = back && back.done > 0 && back.done < NAMES.length;
  if (!busy) {
    if (key === front.key) return;
    back ??= newSheet();
    begin(back, key, cell, p);
  }
  paintNext(back!, PER_FRAME, p);
  if (back!.done === NAMES.length) {
    [front, back] = [back, front];
    back!.done = 0;
  }
}

/** Zeichnet ein Bild mit der Höhe `h` auf den Punkt (x, y). */
export function drawDecor(ctx: Ctx, name: Sprite, x: number, y: number, h: number): void {
  const c = front!.cuts[name];
  ctx.drawImage(front!.canvas, c.sx, c.sy, c.sw, c.sh, x + c.x * h, y + c.y * h, c.w * h, c.h * h);
}

/** Schatten eines Dings der Höhe `h`, das auf (x, y) steht. Je tiefer die Sonne, desto länger. */
export function drawShadow(ctx: Ctx, x: number, y: number, h: number, low: number): void {
  const c = front!.cuts.shade;
  const long = h * (0.75 + 2 * low);
  ctx.drawImage(front!.canvas, c.sx, c.sy, c.sw, c.sh, x - long, y - h * 0.11, long + h * 0.3, h * 0.24);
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
