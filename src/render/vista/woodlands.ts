import { smoothstep } from '../../core/math';
import { lake } from './brush';
import { combine, glades, outcrops, trails } from './details';
import type { Crest, Pane } from './pane';
import { castle, STYLES, village } from './places';
import { row } from './plains';
import { hills, type Shape } from './ranges';
import type { Vista } from './regions';

/** Die gemalte Ferne der beiden Waldgebirge: Bayerischer Wald und Thüringer Wald. */

/** Breite, runde Waldberge, die weich ineinander übergehen */
const swells = (wide: number, tall: number): Shape => (t) => (x) => {
  const at = Math.floor(x / wide);
  let sum = 0;
  for (let n = at - 2; n <= at + 2; n++) {
    const d = Math.abs(x - (n + 0.5 + 0.7 * (t.rand(n, 30) - 0.5)) * wide) / (wide * (0.75 + 0.5 * t.rand(n, 31)));
    if (d < 1) sum += (0.35 + 0.65 * t.rand(n, 32)) ** 1.3 * (0.5 + 0.5 * Math.cos(Math.PI * d)) ** 1.1;
  }
  // Wo sich zwei Kuppen überschneiden, läuft die Höhe weich aus, statt sich zu türmen.
  return tall * (0.14 + 0.82 * Math.tanh(sum * 1.05) + 0.05 * t.noise(x / 42, 33));
};

/** Der Rennsteig: ein Kamm, der kaum absinkt, mit vielen kleinen Buckeln */
const crestline = (tall: number): Shape => (t) => (x) =>
  tall * (0.76 + 0.2 * (t.noise(x / 420, 30) - 0.5) + 0.2 * (t.noise(x / 110, 31) - 0.5) + 0.06 * (t.noise(x / 30, 32) - 0.5));

/** Vom Kamm laufen Rippen herab, dazwischen liegen Täler: breite Rücken, schmale Einschnitte, keiner wie der andere. */
const spurs = (gap: number, tall: number): Shape => (t) => (x) => {
  const bent = x / gap + 1.3 * (t.noise(x / (gap * 1.4), 30) - 0.5);
  const at = Math.floor(bent);
  const v = bent - at;
  const notch = 1 - smoothstep(0, 0.2 + 0.2 * t.rand(at, 33), Math.min(v, 1 - v));
  const ridge = 0.62 + 0.36 * t.noise(x / (gap * 1.1), 31) + 0.08 * (t.noise(x / 52, 32) - 0.5);
  return tall * ridge * (1 - 0.4 * notch);
};

/** Die höchste Stelle in einem Fenster, dort stehen Gipfelbauten. */
function highest(crest: Crest, from: number, wide: number): number {
  let best = from;
  for (let x = from; x < from + wide; x += 10) if (crest(x) > crest(best)) best = x;
  return best;
}

/** Zwei weiße Radarkuppeln und das Gipfelkreuz, so kennt man den Arber schon von Weitem. */
const arber = (t: Pane, crest: Crest) => t.each(4800, 100, (n) => {
  const top = highest(crest, n * 4800 + 200, 900);
  const foot = -crest(top) + 6;
  t.box(t.tone('#cfcabd', 1, -0.15), top - 22, foot - 9, 44, 11);
  for (const [dx, s] of [[-13, 1.5], [12, 1.3]] as const) {
    t.box(t.tone('#e4e0d4', 1, -0.2), top + dx - 4 * s, foot - 9 - 15 * s, 8 * s, 15 * s);
    t.box(t.tone('#6e7682', 1, -0.15), top + dx - 6 * s, foot - 10 - 15 * s, 12 * s, 2);
    t.ctx.fillStyle = t.tone('#fbfbf6', 1, -0.35);
    t.ctx.beginPath();
    t.ctx.arc(top + dx, foot - 9 - 19.5 * s, 6.2 * s, 0, Math.PI * 2);
    t.ctx.fill();
  }
  const y = -crest(top + 40) + 2;
  t.box(t.tone('#4d3a2c'), top + 39, y - 14, 1.8, 14);
  t.box(t.tone('#4d3a2c'), top + 35, y - 11.5, 10, 1.8);
});

/** Kahle Kuppen mit hellen Blockhalden, wie am Lusen */
const boulders = (t: Pane, crest: Crest) => t.each(760, 120, (n) => {
  if (t.rand(n, 60) > 0.7) return;
  const top = highest(crest, n * 760 + 80, 500);
  for (let k = 0; k < 150; k++) {
    const u = t.rand(n * 256 + k, 61) * 2 - 1;
    const v = t.rand(n * 256 + k, 62) ** 1.4;
    const x = top + u * (14 + 44 * v);
    const y = -crest(x) + 1 + v * 26 * (1 - 0.5 * u * u);
    const r = 1.2 + 2 * t.rand(n * 256 + k, 63);
    t.poly(t.tone(k % 3 ? '#cbc7b8' : '#a4a196'), [[x - r, y + r * 0.6], [x - r * 0.4, y - r * 0.6], [x + r * 0.8, y - r * 0.4], [x + r, y + r * 0.6]]);
  }
});

/** Glashütte: langes Haus mit hohem Schornstein, aus dem es raucht */
function glassworks(t: Pane, x: number, y: number): void {
  t.box(t.tone('#b9684c'), x - 17, y - 9, 34, 9);
  t.poly(t.tone('#5a4436'), [[x - 19, y - 8.5], [x - 13, y - 15], [x + 13, y - 15], [x + 19, y - 8.5]]);
  for (let k = 0; k < 5; k++) t.box(t.tone('#ffd98a', 0.9, -0.1), x - 13 + k * 6, y - 6, 2.4, 3.4);
  t.box(t.tone('#9c5440'), x + 9, y - 34, 3.6, 26);
  t.ctx.fillStyle = t.tone('#f2f1ea', 0.55);
  for (let k = 0; k < 4; k++) {
    t.ctx.beginPath();
    t.ctx.arc(x + 12 + k * 5, y - 38 - k * 4.5, 3 + k * 1.4, 0, Math.PI * 2);
    t.ctx.fill();
  }
}

export const BAYERWALD: Vista = [
  // Kamm hinter Kamm, je weiter desto blauer: das Waldmeer bis nach Böhmen
  hills({ id: 1, parallax: 0.02, base: 62, up: 250, haze: 0.82, shape: swells(320, 200), land: 'meadow', field: [40, 8], trees: { kind: 'fir', size: 4 }, woods: 1, mist: 0.3 }),
  hills({ id: 2, parallax: 0.042, base: 49, up: 250, haze: 0.64, shape: swells(400, 200), land: 'meadow', field: [40, 8], trees: { kind: 'fir', size: 4.5 }, woods: 0.97, mist: 0.34, extra: arber }),
  hills({ id: 3, parallax: 0.072, base: 37, up: 200, haze: 0.45, shape: swells(350, 158), land: 'meadow', field: [40, 8], trees: { kind: 'fir', second: 'dead', share: 0.22, size: 5.5 }, woods: 0.95, mist: 0.36, extra: combine(boulders, glades(210, 0.45, 18, '#a8a880')) }),
  hills({ id: 4, parallax: 0.12, base: 25, up: 144, haze: 0.28, shape: swells(300, 112), land: 'meadow', field: [40, 9], trees: { kind: 'fir', second: 'dead', share: 0.28, size: 7 }, woods: 0.92, mist: 0.3, extra: combine(glades(190, 0.55, 20), outcrops(360, 0.4, '#cbc7b8', '#6f6e70', 3.4), trails(340, 0.5)) }),
  hills({
    id: 5, parallax: 0.19, base: 12, up: 88, haze: 0.15, shape: swells(270, 62), land: 'meadow', field: [44, 9], trees: { kind: 'fir', second: 'leaf', share: 0.2, size: 9 }, woods: 0.72, mist: 0.2,
    // Rodungsinseln mit Glasmacherdörfern
    extra: (t, crest) => t.each(620, 100, (n, x) => {
      const at = x + 300 * t.rand(n, 60);
      const y = -crest(at) + 26;
      t.ctx.fillStyle = t.tone('#a5c56c');
      t.ctx.beginPath();
      t.ctx.ellipse(at, y, 84, 15, 0, 0, Math.PI * 2);
      t.ctx.fill();
      village(t, STYLES.alpine, n, at - 26, () => y + 2, 6, 7);
      if (t.rand(n, 61) < 0.7) glassworks(t, at + 38, y + 5);
    }),
  }),
  hills({
    id: 6, parallax: 0.29, base: 1, up: 54, haze: 0.04, shape: swells(240, 32), land: 'meadow', field: [80, 10], trees: { kind: 'fir', size: 11 }, woods: 0.62, mist: 0,
    // Dunkle Waldseen wie der Rachelsee
    extra: combine(glades(260, 0.6, 30), outcrops(320, 0.4, '#c3c0b4', '#5f6064', 4.6, 10), (t, crest) => t.each(700, 120, (n, x) => { if (t.rand(n, 62) < 0.6) lake(t, x + 200 * t.rand(n, 63), -crest(x + 200 * t.rand(n, 63)) + 24, 58, 6, n); })),
  }),
];

/** Sendemasten und Turm auf dem Inselsberg */
const masts = (t: Pane, crest: Crest) => t.each(4800, 80, (n) => {
  const top = highest(crest, n * 4800 + 200, 800);
  for (const [dx, h] of [[-11, 56], [10, 42]] as const) {
    const y = -crest(top + dx) + 3;
    t.box(t.tone('#e9e6de', 1, -0.15), top + dx - 1.5, y - h, 3, h);
    for (let k = 0; k < 3; k++) t.box(t.tone('#c4473a', 1, -0.15), top + dx - 1.5, y - h + k * 11, 3, 5.5);
    t.box(t.tone('#cfccc2', 1, -0.1), top + dx - 4.5, y - h * 0.45, 9, 3.4);
  }
  const y = -crest(top) + 3;
  t.box(t.tone('#cbbfa5'), top - 2.6, y - 15, 5.2, 15);
  t.poly(t.tone('#46525f'), [[top - 3.6, y - 15], [top, y - 20], [top + 3.6, y - 15]]);
  for (const dx of [-24, 18]) {
    const at = -crest(top + dx) + 3;
    t.box(t.tone('#ebe5d6'), top + dx - 6, at - 5, 12, 5);
    t.poly(t.tone('#46525f'), [[top + dx - 7, at - 4.6], [top + dx - 4, at - 9], [top + dx + 4, at - 9], [top + dx + 7, at - 4.6]]);
  }
});

export const THUERINGEN: Vista = [
  hills({ id: 1, parallax: 0.025, base: 58, up: 168, haze: 0.74, shape: crestline(140), land: 'mixed', field: [40, 6], trees: { kind: 'fir', size: 4 }, woods: 0.98, mist: 0.5 }),
  hills({ id: 2, parallax: 0.05, base: 47, up: 178, haze: 0.52, shape: crestline(152), land: 'meadow', field: [40, 7], trees: { kind: 'fir', second: 'leaf', share: 0.2, size: 5 }, woods: 0.96, mist: 0.5, extra: masts }),
  hills({
    id: 3, parallax: 0.09, base: 34, up: 130, haze: 0.33, shape: spurs(380, 100), land: 'meadow', field: [40, 8], trees: { kind: 'fir', second: 'leaf', share: 0.34, size: 6 }, woods: 0.92, mist: 0.4,
    // Die Wartburg steht vorn auf einer Rippe über dem Tal.
    extra: (t, crest) => t.each(4400, 60, (n) => {
      const at = highest(crest, n * 4400 + 420, 300);
      castle(t, at, -crest(at) + 6, 6.6);
    }),
  }),
  hills({ id: 4, parallax: 0.14, base: 25, up: 80, haze: 0.2, shape: spurs(430, 56), land: 'mixed', field: [50, 8], trees: { kind: 'leaf', second: 'fir', share: 0.5, size: 7 }, woods: 0.66, villages: { style: STYLES.slate, every: 300, chance: 0.85, size: 6.2 }, mist: 0.18, extra: combine(glades(240, 0.45, 18), trails(300, 0.6, '#efe6cc')) }),
  // Davor das Becken: flach, weit, ein Feld am anderen
  row({ id: 5, parallax: 0.19, base: 15, haze: 0.1, land: 'mixed', field: [96, 7], groves: { kind: 'leaf', share: 0.16, size: 6, tall: 8 }, villages: { style: STYLES.slate, every: 420, chance: 0.65, size: 6 } }),
  row({ id: 6, parallax: 0.28, base: 4, haze: 0.03, land: 'mixed', field: [130, 10], groves: { kind: 'leaf', share: 0.14, size: 9, tall: 9 } }),
];
