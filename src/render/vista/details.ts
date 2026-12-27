import { season } from '../season';
import type { Crest, Pane } from './pane';
import { house, type Style } from './places';

/**
 * Woran man eine ferne Kette erkennt. Jede Funktion liefert einen Pinsel, der auf die
 * fertige Reihe malt. Alle stehen nur vom Zufall und vom Ort ab, nie vom Streifen.
 */
export type Detail = (t: Pane, crest: Crest) => void;

export const combine = (...list: Detail[]): Detail => (t, crest) => list.forEach((d) => d(t, crest));

/** Rodungen und Bergwiesen: helle Flecken mit Saum, die den Wald gliedern */
export const glades = (gap: number, share: number, wide: number, color = '#a3c46a'): Detail => (t, crest) => t.each(gap, wide * 3, (n, x0) => {
  if (t.rand(n, 70) > share) return;
  const x = x0 + gap * t.rand(n, 71);
  const h = crest(x);
  if (h < 14) return;
  const d = 7 + t.rand(n, 72) * Math.min(h * 0.7, 46);
  const half = wide * (0.6 + 0.8 * t.rand(n, 73));
  const tall = half * 0.24;
  const lean = (crest(x + half) - crest(x - half)) / (half * 2);
  for (const [grow, fill] of [[1.16, '#4f7546'], [1, color]] as const) {
    t.ctx.fillStyle = t.tone(fill, grow > 1 ? 0.6 : 0.95);
    t.ctx.beginPath();
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      const r = grow * (0.75 + 0.45 * t.rand(n * 16 + i, 74));
      const dx = Math.cos(a) * half * r;
      t.ctx.lineTo(x + dx, -h + d + Math.sin(a) * tall * r - lean * dx);
    }
    t.ctx.fill();
  }
});

/** Wege, die sich vom Kamm ins Tal winden */
export const trails = (gap: number, share: number, color = '#e4d8ae'): Detail => (t, crest) => t.each(gap, 90, (n, x0) => {
  if (t.rand(n, 75) > share) return;
  const x = x0 + gap * 0.6 * t.rand(n, 76);
  const h = crest(x);
  if (h < 24) return;
  const lean = t.rand(n, 77) - 0.5;
  const deep = Math.min(h + 6, 78);
  t.ctx.strokeStyle = t.tone(color, 0.92);
  t.ctx.lineWidth = 1;
  t.ctx.beginPath();
  for (let d = 3; d <= deep; d += 4) t.ctx.lineTo(x + lean * d * 1.6 + 8 * Math.sin(d / 9 + n), -crest(x) + d);
  t.ctx.stroke();
});

/** Felsen am Hang: helle Oberseite, dunkle Wetterseite */
export const outcrops = (gap: number, share: number, light: string, dark: string, size: number, depth = 16): Detail => (t, crest) => t.each(gap, 30, (n, x0) => {
  if (t.rand(n, 78) > share) return;
  const x = x0 + gap * t.rand(n, 79);
  const h = crest(x);
  if (h < 16) return;
  const count = 2 + Math.floor(3 * t.rand(n, 80));
  for (let k = 0; k < count; k++) {
    const w = size * (0.45 + 0.7 * t.rand(n * 8 + k, 81));
    const tall = w * (0.9 + 1.1 * t.rand(n * 8 + k, 82));
    const at = x + (k - count / 2) * size * 1.1;
    const y = -crest(at) + 3 + depth * t.rand(n * 8 + k, 83);
    t.poly(t.tone(light, 1, -0.08), [[at - w, y + tall], [at - w * 0.75, y + 1], [at - w * 0.1, y - 1], [at + w * 0.7, y + 1], [at + w, y + tall * 0.85]]);
    t.poly(t.tone(dark, 0.75), [[at - w, y + tall], [at - w * 0.75, y + 1], [at - w * 0.2, y + 0.5], [at - w * 0.35, y + tall * 0.95]]);
  }
});

/** Hecken, die quer über den Hang laufen */
export const hedgerows = (depths: readonly number[], size: number, share: number): Detail => (t, crest) => depths.forEach((depth, row) => {
  for (const [color, grow, lift] of [['#3f6b3c', 1, 0], ['#6c964c', 0.55, 0.45]] as const) {
    t.ctx.fillStyle = t.tone(color);
    t.ctx.beginPath();
    t.each(size * 1.25, 20, (n, x) => {
      if (t.noise(x / 52 + row * 7, 84) > share) return;
      const y = -crest(x) + depth + 9 * (t.noise(x / 70, 85 + row) - 0.5);
      const r = size * (0.55 + 0.6 * t.rand(n * 4 + row, 86)) * grow;
      t.ctx.moveTo(x + r, y - r * lift);
      t.ctx.arc(x, y - r * lift, r, 0, Math.PI * 2);
    });
    t.ctx.fill();
  }
});

/** Lauter kleine Dinge in Trupps: Wacholder (spitz), Ginster oder Herden (rund) */
export const speckle = (gap: number, share: number, color: string, size: number, shape: 'spike' | 'dot', depth: number): Detail => (t, crest) => {
  t.ctx.fillStyle = t.tone(color, 1, -0.05);
  t.ctx.beginPath();
  t.each(gap, gap, (n, x0) => {
    if (t.rand(n, 87) > share) return;
    const x = x0 + gap * t.rand(n, 88);
    if (crest(x) < 10) return;
    const d = 5 + depth * t.rand(n, 89);
    for (let k = 0; k < 9; k++) {
      const at = x + (t.rand(n * 16 + k, 90) - 0.5) * gap * 0.55;
      const y = -crest(at) + d + 9 * t.rand(n * 16 + k, 91);
      const r = size * (0.6 + 0.7 * t.rand(n * 16 + k, 92));
      if (shape === 'spike') {
        t.ctx.moveTo(at - r * 0.6, y);
        t.ctx.lineTo(at, y - r * 2.6);
        t.ctx.lineTo(at + r * 0.6, y);
      } else {
        t.ctx.moveTo(at + r, y);
        t.ctx.ellipse(at, y, r, r * 0.7, 0, 0, Math.PI * 2);
      }
    }
  });
  t.ctx.fill();
};

/** Obstwiesen: kleine runde Kronen in Reih und Glied, im Frühling weiß */
export const orchards = (gap: number, share: number, size: number, depth: number): Detail => (t, crest) => {
  const colors = season() === 'spring' ? ['#c9d2bc', '#ffffff'] : ['#3f6b3c', '#6a9c55'];
  for (let pass = 0; pass < 2; pass++) {
    t.ctx.fillStyle = t.tone(colors[pass]);
    t.ctx.beginPath();
    t.each(gap, gap, (n, x0) => {
      if (t.rand(n, 93) > share) return;
      const x = x0 + gap * 0.5 * t.rand(n, 94);
      const d = 9 + depth * t.rand(n, 95);
      for (let k = 0; k < 14; k++) {
        const at = x + (k % 5) * size * 3.4 + Math.floor(k / 5) * size * 1.7;
        const y = -crest(at) + d + Math.floor(k / 5) * size * 2.4;
        const r = size * (pass ? 0.6 : 1);
        t.ctx.moveTo(at + pass * size * 0.3 + r, y - pass * size * 0.35);
        t.ctx.arc(at + pass * size * 0.3, y - pass * size * 0.35, r, 0, Math.PI * 2);
      }
    });
    t.ctx.fill();
  }
};

/** Rebhänge: Flecken mit senkrechten Zeilen */
export const vineyards = (gap: number, share: number): Detail => (t, crest) => t.each(gap, 80, (n, x0) => {
  if (t.rand(n, 96) > share) return;
  const x = x0 + gap * t.rand(n, 97);
  const h = crest(x);
  if (h < 18) return;
  const half = 22 + 20 * t.rand(n, 98);
  const top = Math.min(h * 0.45, 24);
  const at = (dx: number, d: number): [number, number] => [x + dx - d * 0.25, -crest(x + dx) + d];
  t.poly(t.tone('#c2ae7c'), [at(-half, top), at(-half * 0.3, top - 3), at(half, top), at(half * 0.9, top + 20), at(-half * 0.95, top + 20)]);
  t.ctx.strokeStyle = t.tone('#4f7a34');
  t.ctx.lineWidth = 1.1;
  t.ctx.beginPath();
  for (let dx = -half + 3; dx < half - 2; dx += 3.6) {
    t.ctx.moveTo(...at(dx, top + 1));
    t.ctx.lineTo(...at(dx, top + 19));
  }
  t.ctx.stroke();
});

/** Einzelne Häuser am Hang: Almen, Höfe, Bauden */
export const crofts = (gap: number, share: number, style: Style, u: number, depth: number): Detail => (t, crest) => t.each(gap, 30, (n, x0) => {
  if (t.rand(n, 99) > share) return;
  const x = x0 + gap * t.rand(n, 100);
  const h = crest(x);
  if (h < 12) return;
  const y = -h + 8 + Math.min(depth, h * 0.6) * t.rand(n, 101);
  t.ctx.fillStyle = t.tone('#a9c96e', 0.85);
  t.ctx.beginPath();
  t.ctx.ellipse(x, y + 1, u * 3.4, u * 0.9, 0, 0, Math.PI * 2);
  t.ctx.fill();
  house(t, style, n * 4 + 1, x, y + u * 0.3, u);
});

/** Deich quer durchs flache Land */
export const dikes = (gap: number, share: number, depth: number): Detail => (t, crest) => t.each(gap, gap, (n, x0) => {
  if (t.rand(n, 102) > share) return;
  const x = x0 + gap * 0.3 * t.rand(n, 103);
  const long = gap * (0.45 + 0.3 * t.rand(n, 104));
  const y = (at: number) => -crest(at) + depth;
  const high = (at: number) => 3.6 * Math.max(0, Math.min(1, (at - x) / 18, (x + long - at) / 18));
  for (const [color, lift, drop] of [['#6d964c', 1, 1.2], ['#a3c86a', 1, -0.45], ['#e0dbb4', 1.05, -0.9]] as const) {
    t.ctx.fillStyle = t.tone(color);
    t.ctx.beginPath();
    for (let at = x; at <= x + long; at += 4) t.ctx.lineTo(at, y(at) - high(at) * lift);
    for (let at = x + long; at >= x; at -= 4) t.ctx.lineTo(at, y(at) + (drop > 0 ? drop : high(at) * drop));
    t.ctx.fill();
  }
});

/** Alleen: gleichmäßige Baumreihen entlang einer hellen Straße */
export const avenues = (gap: number, share: number, size: number, depth: number): Detail => (t, crest) => t.each(gap, gap, (n, x0) => {
  if (t.rand(n, 105) > share) return;
  const x = x0 + gap * 0.2 * t.rand(n, 106);
  const long = gap * 0.7;
  const slant = (t.rand(n, 107) - 0.5) * 10;
  const y = (at: number) => -crest(at) + depth + (slant * (at - x)) / long;
  t.ctx.strokeStyle = t.tone('#d8d2bc');
  t.ctx.lineWidth = 1.2;
  t.ctx.beginPath();
  for (let at = x; at <= x + long; at += 4) t.ctx.lineTo(at, y(at) + 0.8);
  t.ctx.stroke();
  for (const [color, grow] of [['#3f6b3c', 1], ['#83ad5c', 0.55]] as const) {
    t.ctx.fillStyle = t.tone(color);
    t.ctx.beginPath();
    for (let at = x; at <= x + long; at += size * 2.4) {
      t.ctx.moveTo(at + size * grow, y(at) - size * (1.6 - grow * 0.2));
      t.ctx.ellipse(at + (1 - grow) * size * 0.6, y(at) - size * (2.2 - grow), size * grow, size * grow * 1.15, 0, 0, Math.PI * 2);
    }
    t.ctx.fill();
  }
});

/** Heller Sand zwischen den Kiefern, mancherorts eine Düne */
export const sands = (gap: number, share: number): Detail => glades(gap, share, 24, '#ddcb92');
