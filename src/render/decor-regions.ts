import { hash } from '../core/random';
import { blob, footShadow, shape, type Painter } from './decor';
import { seasonLook } from './season';

/** Die Dinge, an denen man eine Gegend aus der Nähe erkennt. Alle eine Einheit hoch, Fuß am Ursprung. */

/** Obstbaum auf der Streuobstwiese: rund und niedrig, im Frühling weiß, später voller Äpfel */
const fruit: Painter = (ctx, c) => {
  footShadow(ctx, 0.45);
  shape(ctx, c('#5b4636'), [[-0.06, 0], [0.06, 0], [0.04, 0.3], [0.16, 0.5], [0.1, 0.52], [0, 0.4], [-0.14, 0.52], [-0.18, 0.5], [-0.04, 0.3]]);
  const bloom = seasonLook().fruit === 'blossom';
  blob(ctx, c(bloom ? '#c3cdb4' : '#35653c'), [[-0.26, 0.62, 0.24], [0.24, 0.6, 0.26], [0, 0.74, 0.27]]);
  blob(ctx, c(bloom ? '#eef0e4' : '#4b8147'), [[-0.18, 0.68, 0.19], [0.18, 0.7, 0.21], [0.02, 0.8, 0.19]]);
  blob(ctx, c(bloom ? '#ffffff' : '#6a9c55'), [[0.25, 0.74, 0.11], [0.04, 0.88, 0.11], [-0.2, 0.74, 0.08]]);
  if (seasonLook().fruit !== 'fruit') return;
  ctx.fillStyle = c('#d8432f');
  for (let i = 0; i < 14; i++) ctx.fillRect(-0.38 + 0.74 * hash(211, i, 1), -0.52 - 0.34 * hash(211, i, 2), 0.05, 0.05);
};

/** Heuhaufen auf der Bergwiese */
const hay: Painter = (ctx, c) => {
  footShadow(ctx, 0.5);
  shape(ctx, c('#5b4331'), [[-0.02, 0], [0.02, 0], [0.02, 1], [-0.02, 1]]);
  ctx.fillStyle = c('#c2a75c');
  ctx.beginPath();
  ctx.moveTo(-0.46, 0);
  ctx.quadraticCurveTo(-0.42, -0.75, 0, -0.9);
  ctx.quadraticCurveTo(0.42, -0.75, 0.46, 0);
  ctx.fill();
  shape(ctx, c('#dcc478'), [[0.04, 0.02], [0.4, 0.02], [0.28, 0.56], [0.04, 0.86]]);
};

/** Almhütte: flaches Dach mit Steinen beschwert, Holz über weißem Sockel */
const alm: Painter = (ctx, c) => {
  footShadow(ctx, 0.95);
  shape(ctx, c('#d9d3c4'), [[-0.85, 0], [0.85, 0], [0.85, 0.24], [-0.85, 0.24]]);
  shape(ctx, c('#7a4f32'), [[-0.85, 0.24], [0.85, 0.24], [0.85, 0.5], [0, 0.78], [-0.85, 0.5]]);
  ctx.fillStyle = c('#5c3a26');
  for (const y of [0.32, 0.41]) ctx.fillRect(-0.85, -y, 1.7, 0.018);
  shape(ctx, c('#3a2a20'), [[-0.14, 0], [0.1, 0], [0.1, 0.36], [-0.14, 0.36]]);
  ctx.fillStyle = c('#f0e6c8');
  for (const x of [-0.62, 0.36]) ctx.fillRect(x, -0.42, 0.22, 0.12);
  shape(ctx, c('#8b7a6a'), [[-1.12, 0.42], [0, 0.82], [1.12, 0.42], [1.12, 0.54], [0, 0.96], [-1.12, 0.54]]);
  shape(ctx, c('#a4937f'), [[0, 0.82], [1.12, 0.42], [1.12, 0.54], [0, 0.96]]);
  blob(ctx, c('#b9b5aa'), [[-0.68, 0.73, 0.05], [-0.3, 0.87, 0.055], [0.34, 0.86, 0.05], [0.72, 0.72, 0.045]]);
};

/** Stadel aus dunklen Brettern, wie er einzeln in den Wiesen steht */
const barnlet: Painter = (ctx, c) => {
  footShadow(ctx, 0.7);
  shape(ctx, c('#8a6446'), [[-0.6, 0], [0.6, 0], [0.6, 0.5], [-0.6, 0.5]]);
  ctx.fillStyle = c('#6a4a33');
  for (let x = -0.54; x < 0.58; x += 0.14) ctx.fillRect(x, -0.5, 0.025, 0.5);
  shape(ctx, c('#33241b'), [[-0.14, 0], [0.16, 0], [0.16, 0.34], [-0.14, 0.34]]);
  shape(ctx, c('#5e5048'), [[-0.78, 0.44], [-0.26, 0.82], [0.34, 0.82], [0.78, 0.44]]);
  shape(ctx, c('#7b6b60'), [[0.02, 0.82], [0.34, 0.82], [0.78, 0.44], [0.2, 0.44]]);
};

/** Holzpolter am Waldweg */
const stack: Painter = (ctx, c) => {
  footShadow(ctx, 0.85);
  const rows = [6, 5, 4];
  rows.forEach((n, row) => {
    for (let i = 0; i < n; i++) {
      const x = (i - (n - 1) / 2) * 0.28;
      blob(ctx, c('#6e5138'), [[x, 0.14 + row * 0.24, 0.14]]);
      blob(ctx, c('#cfa878'), [[x, 0.14 + row * 0.24, 0.095]]);
    }
  });
};

/** Hochsitz am Waldrand */
const seat: Painter = (ctx, c) => {
  footShadow(ctx, 0.3);
  ctx.strokeStyle = c('#6a4a33');
  ctx.lineWidth = 0.045;
  ctx.beginPath();
  for (const s of [-1, 1]) {
    ctx.moveTo(s * 0.3, 0);
    ctx.lineTo(s * 0.17, -0.66);
    ctx.moveTo(s * 0.27, -0.14);
    ctx.lineTo(-s * 0.2, -0.56);
  }
  ctx.stroke();
  shape(ctx, c('#80593c'), [[-0.2, 0.62], [0.2, 0.62], [0.2, 0.86], [-0.2, 0.86]]);
  shape(ctx, c('#33241b'), [[-0.13, 0.7], [0.13, 0.7], [0.13, 0.8], [-0.13, 0.8]]);
  shape(ctx, c('#4f4238'), [[-0.27, 0.84], [0.27, 0.9], [0.24, 1], [-0.24, 0.95]]);
};

/** Frei stehende Felsnadeln: waagerechte Bänke, Licht von rechts */
const needles = (base: string, bright: string, dark: string, green: string): Painter => (ctx, c) => {
  footShadow(ctx, 0.5);
  for (const [x, h, w, id] of [[-0.3, 0.68, 0.15, 1], [0.05, 1, 0.19, 2], [0.36, 0.5, 0.14, 3]] as const) {
    const lean = 0.05 * (hash(212, id, 1) - 0.5);
    shape(ctx, c(base), [[x - w, 0], [x - w * 0.8, h * 0.35], [x - w * 0.95, h * 0.62], [x - w * 0.62 + lean, h * 0.95], [x + lean, h], [x + w * 0.7 + lean, h * 0.93], [x + w * 0.6, h * 0.66], [x + w * 0.9, h * 0.4], [x + w, 0]]);
    shape(ctx, c(dark), [[x - w, 0], [x - w * 0.8, h * 0.35], [x - w * 0.95, h * 0.62], [x - w * 0.62 + lean, h * 0.95], [x - w * 0.25, h * 0.7], [x - w * 0.35, 0]]);
    shape(ctx, c(bright), [[x + w * 0.2, h * 0.96], [x + w * 0.7 + lean, h * 0.93], [x + w * 0.6, h * 0.66], [x + w * 0.9, h * 0.4], [x + w * 0.35, h * 0.3]]);
    ctx.fillStyle = c(dark);
    for (const v of [0.34, 0.63, 0.86]) ctx.fillRect(x - w * 0.8, -h * v, w * 1.6, 0.014);
    blob(ctx, c(green), [[x + lean - w * 0.3, h * 0.99, 0.055], [x + lean + w * 0.2, h * 1.01, 0.045]]);
  }
};

/** Klippe aus übereinanderliegenden rundlichen Granitblöcken, wie im Harz */
const tor: Painter = (ctx, c) => {
  footShadow(ctx, 0.75);
  const slab = (x: number, y: number, w: number, h: number) => {
    ctx.fillStyle = c('#8b8882');
    ctx.beginPath();
    ctx.roundRect(x - w, -y - h, w * 2, h, h * 0.42);
    ctx.fill();
    ctx.fillStyle = c('#b4b0a6');
    ctx.beginPath();
    ctx.roundRect(x - w * 0.2, -y - h, w * 1.2, h * 0.62, h * 0.3);
    ctx.fill();
  };
  slab(-0.25, 0, 0.5, 0.3);
  slab(0.35, 0, 0.38, 0.26);
  slab(-0.06, 0.27, 0.46, 0.27);
  slab(0.04, 0.52, 0.34, 0.25);
  slab(-0.05, 0.75, 0.25, 0.22);
};

/** Blockhalde: viele Brocken dicht an dicht */
const blocks = (dark: string, light: string): Painter => (ctx, c) => {
  for (let i = 0; i < 34; i++) {
    const x = (hash(213, i, 1) - 0.5) * 2.2 * (1 - 0.3 * (i / 34));
    const y = hash(213, i, 2) * 0.55 * (1 - Math.abs(x) * 0.5);
    const r = 0.08 + 0.13 * hash(213, i, 3);
    shape(ctx, c(dark), [[x - r, y], [x - r * 0.6, y + r * 1.1], [x + r * 0.4, y + r * 1.25], [x + r, y + r * 0.3], [x + r * 0.7, y - r * 0.2]]);
    shape(ctx, c(light), [[x - r * 0.3, y + r * 1.12], [x + r * 0.4, y + r * 1.25], [x + r, y + r * 0.3], [x + r * 0.15, y + r * 0.45]]);
  }
};

/** Offene Grube mit Abbauwand: in der Eifel rotschwarze Lava, im Teutoburger Wald heller Kalk */
const pit = (wall: string, band: string, floor: string): Painter => (ctx, c) => {
  shape(ctx, c(floor), [[-1.1, 0], [1.1, 0], [0.85, 0.12], [-0.9, 0.14]]);
  shape(ctx, c(wall), [[-0.9, 0.1], [-0.72, 0.68], [-0.3, 0.84], [0.12, 0.66], [0.5, 0.9], [0.82, 0.56], [0.88, 0.1]]);
  shape(ctx, c(band), [[-0.8, 0.4], [-0.3, 0.52], [0.14, 0.38], [0.52, 0.56], [0.84, 0.36], [0.85, 0.24], [0.5, 0.42], [0.12, 0.26], [-0.32, 0.4], [-0.84, 0.26]]);
  shape(ctx, c(floor), [[-0.5, 0.08], [-0.2, 0.34], [0.05, 0.08]]);
  blob(ctx, c('#4c7a3e'), [[-0.66, 0.72, 0.1], [-0.34, 0.86, 0.12], [0.52, 0.92, 0.11], [0.74, 0.66, 0.09]]);
};

/** Holzsteg mit Ruderboot */
const jetty: Painter = (ctx, c) => {
  shape(ctx, 'rgba(255,255,255,0.3)', [[-1, -0.04], [1, -0.04], [0.8, 0.03], [-0.8, 0.03]]);
  shape(ctx, c('#8a6a4a'), [[-1, 0.18], [0.3, 0.18], [0.3, 0.27], [-1, 0.27]]);
  ctx.fillStyle = c('#5a4230');
  for (const x of [-0.9, -0.55, -0.2, 0.18]) ctx.fillRect(x, -0.2, 0.06, 0.2);
  shape(ctx, c('#b8492f'), [[0.36, 0.2], [1.05, 0.2], [0.9, 0.02], [0.5, 0.02]]);
  shape(ctx, c('#f1ece0'), [[0.36, 0.2], [1.05, 0.2], [1.02, 0.24], [0.39, 0.24]]);
};

/** Weißstorch auf der feuchten Wiese */
const stork: Painter = (ctx, c) => {
  footShadow(ctx, 0.3);
  ctx.strokeStyle = c('#d65a35');
  ctx.lineWidth = 0.035;
  ctx.beginPath();
  ctx.moveTo(-0.04, 0);
  ctx.lineTo(-0.02, -0.46);
  ctx.moveTo(0.1, 0);
  ctx.lineTo(0.06, -0.46);
  ctx.stroke();
  ctx.fillStyle = c('#f7f5ee');
  ctx.beginPath();
  ctx.ellipse(0, -0.56, 0.27, 0.15, -0.22, 0, Math.PI * 2);
  ctx.fill();
  shape(ctx, c('#26272b'), [[-0.34, 0.46], [-0.1, 0.56], [0.02, 0.5], [-0.14, 0.42]]);
  shape(ctx, c('#f7f5ee'), [[0.12, 0.62], [0.24, 0.9], [0.32, 0.9], [0.24, 0.6]]);
  blob(ctx, c('#f7f5ee'), [[0.29, 0.92, 0.07]]);
  shape(ctx, c('#d65a35'), [[0.34, 0.95], [0.56, 0.86], [0.34, 0.89]]);
};

/** Solartische in schräger Reihe */
const solar: Painter = (ctx, c) => {
  footShadow(ctx, 1.1);
  for (const x of [-1.05, -0.35, 0.35]) {
    shape(ctx, c('#8a8d90'), [[x + 0.3, 0], [x + 0.36, 0], [x + 0.36, 0.4], [x + 0.3, 0.4]]);
    shape(ctx, c('#2f4d77'), [[x, 0.18], [x + 0.62, 0.18], [x + 0.74, 0.62], [x + 0.12, 0.62]]);
    shape(ctx, c('#a9cbe6'), [[x + 0.11, 0.58], [x + 0.73, 0.58], [x + 0.74, 0.62], [x + 0.12, 0.62]]);
    shape(ctx, c('#4c6f9c'), [[x + 0.36, 0.18], [x + 0.62, 0.18], [x + 0.74, 0.62], [x + 0.6, 0.62]]);
  }
};

/** Windgeschorener Baum an der Küste, die Krone nach Osten gedrückt */
const windtree: Painter = (ctx, c) => {
  footShadow(ctx, 0.4);
  shape(ctx, c('#57483a'), [[-0.14, 0], [-0.03, 0], [0.12, 0.4], [0.28, 0.6], [0.22, 0.64], [0.02, 0.44]]);
  blob(ctx, c('#35653c'), [[0.04, 0.62, 0.2], [0.34, 0.7, 0.24], [0.62, 0.66, 0.17], [0.3, 0.86, 0.14]]);
  blob(ctx, c('#4b8147'), [[0.14, 0.68, 0.14], [0.42, 0.76, 0.17], [0.66, 0.7, 0.11]]);
  blob(ctx, c('#6a9c55'), [[0.46, 0.82, 0.09], [0.24, 0.86, 0.08]]);
};

/** Kleine Kapelle mit Zwiebel oder Spitze am Weg */
const chapel = (roof: string, cap: 'onion' | 'spire'): Painter => (ctx, c) => {
  footShadow(ctx, 0.5);
  shape(ctx, c('#f3ede0'), [[-0.45, 0], [0.45, 0], [0.45, 0.4], [-0.45, 0.4]]);
  shape(ctx, c(roof), [[-0.54, 0.37], [-0.36, 0.64], [0.36, 0.64], [0.54, 0.37]]);
  shape(ctx, c('#f3ede0'), [[0.1, 0.4], [0.36, 0.4], [0.36, 0.76], [0.1, 0.76]]);
  if (cap === 'onion') {
    blob(ctx, c('#4f7d6e'), [[0.23, 0.82, 0.13]]);
    shape(ctx, c('#4f7d6e'), [[0.19, 0.9], [0.27, 0.9], [0.23, 1.02]]);
  } else shape(ctx, c(roof), [[0.06, 0.75], [0.4, 0.75], [0.23, 1.02]]);
  shape(ctx, c('#4a3326'), [[-0.14, 0], [0.04, 0], [0.04, 0.24], [-0.14, 0.24]]);
};

/** Wegmarke am Höhenweg: Pfosten mit weißem Zeichen */
const marker: Painter = (ctx, c) => {
  footShadow(ctx, 0.2);
  shape(ctx, c('#6a4a33'), [[-0.08, 0], [0.08, 0], [0.08, 1], [-0.08, 1]]);
  shape(ctx, c('#f6f3ea'), [[-0.2, 0.62], [0.2, 0.62], [0.2, 0.94], [-0.2, 0.94]]);
};

/** Schwarzbunte Kuh der Küste */
const holstein: Painter = (ctx, c) => {
  footShadow(ctx, 0.5);
  ctx.fillStyle = c('#2c2b2e');
  for (const x of [-0.46, -0.26, 0.2, 0.38]) ctx.fillRect(x, -0.4, 0.1, 0.4);
  ctx.fillStyle = c('#f4f2ec');
  ctx.beginPath();
  ctx.roundRect(-0.56, -0.86, 1.08, 0.56, 0.18);
  ctx.roundRect(0.4, -0.98, 0.42, 0.32, 0.1);
  ctx.fill();
  blob(ctx, c('#2c2b2e'), [[-0.34, 0.66, 0.18], [0.08, 0.5, 0.15], [0.26, 0.72, 0.13], [0.7, 0.86, 0.1]]);
};

export const REGION_PAINTERS = {
  fruit,
  hay,
  alm,
  barnlet,
  stack,
  seat,
  needles: needles('#c9ab7a', '#e6d0a0', '#8f7652', '#47693f'),
  whitecrag: needles('#d8d2c0', '#f4efe0', '#9a97a0', '#4c7a3e'),
  tor,
  blocks: blocks('#8f8c84', '#c6c3b8'),
  basalt: blocks('#57565a', '#85838a'),
  lavapit: pit('#8d4a38', '#4a3436', '#6b4a40'),
  limepit: pit('#d6cdb4', '#b3a88e', '#c4baa0'),
  jetty,
  stork,
  solar,
  windtree,
  chapel: chapel('#8c4434', 'onion'),
  shrine: chapel('#4d5560', 'spire'),
  marker,
  holstein,
} satisfies Record<string, Painter>;

/** Kasten um jedes Bild: links, oben, rechts, unten */
export const REGION_BOUNDS = {
  fruit: [-0.66, -1.04, 0.54, 0.16], hay: [-0.66, -1.02, 0.5, 0.17], alm: [-1.54, -1.02, 1.16, 0.3], barnlet: [-1.14, -0.86, 0.82, 0.23],
  stack: [-1.42, -0.78, 0.96, 0.28], seat: [-0.5, -1.04, 0.36, 0.1], needles: [-0.82, -1.1, 0.54, 0.17], whitecrag: [-0.82, -1.1, 0.54, 0.17],
  tor: [-1.22, -1, 0.76, 0.25], blocks: [-1.35, -0.85, 1.35, 0.12], basalt: [-1.35, -0.85, 1.35, 0.12], lavapit: [-1.12, -1.03, 1.12, 0.02],
  limepit: [-1.12, -1.03, 1.12, 0.02], jetty: [-1.02, -0.3, 1.07, 0.22], stork: [-0.48, -1.02, 0.58, 0.1], solar: [-1.86, -0.66, 1.2, 0.35],
  windtree: [-0.66, -1.02, 0.82, 0.13], chapel: [-0.8, -1.05, 0.58, 0.17], shrine: [-0.8, -1.05, 0.58, 0.17], marker: [-0.32, -1.02, 0.2, 0.07],
  holstein: [-0.82, -1, 0.84, 0.17],
} as const satisfies Record<keyof typeof REGION_PAINTERS, readonly [number, number, number, number]>;
