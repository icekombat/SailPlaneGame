import type { RegionId } from '../../config/regions';
import { lake, patches, sail, wood } from './brush';
import { balloons, sea, ships, steamer, train, turbines, type Live } from './live';
import type { Pane } from './pane';
import type { Layer } from './panorama';
import { castle, house, lighthouse, STYLES, village } from './places';
import { row } from './plains';
import { BAYERWALD, THUERINGEN } from './woodlands';
import { block, cones, domes, hills, longRidge, massif, peaks, rolling, scarp, tables } from './ranges';

/** Reihen von hinten nach vorn, dazwischen alles, was sich bewegt */
export type Vista = ReadonlyArray<Layer | Live>;

const { north, middle, south, alpine } = STYLES;

const sheep = (t: Pane, x: number, y: number, count: number, id: number) => {
  t.ctx.fillStyle = t.tone('#f6f3ea', 1, -0.1);
  t.ctx.beginPath();
  for (let k = 0; k < count; k++) {
    const [sx, sy] = [x + 34 * t.rand(id * 32 + k, 70), y + 5 * t.rand(id * 32 + k, 71)];
    t.ctx.moveTo(sx + 1.3, sy);
    t.ctx.ellipse(sx, sy, 1.3, 0.9, 0, 0, Math.PI * 2);
  }
  t.ctx.fill();
};

/** Düneninseln vor der Küste */
const islands: Layer = {
  id: 1, parallax: 0.022, base: 59, up: 34, down: 4, haze: 0.42,
  paint(t) {
    t.each(300, 150, (n, x0) => {
      if (t.rand(n, 1) > 0.72) return;
      const half = 50 + 70 * t.rand(n, 2);
      const x = x0 + 80 * t.rand(n, 3);
      const dune = (at: number) => {
        const v = 1 - ((at - x) / half) ** 2;
        return v <= 0 ? -1 : Math.sqrt(v) * (2.6 + 5 * t.noise(at / 13, 4));
      };
      t.ctx.fillStyle = t.tone('#ecdcae');
      t.under(dune, 1.5, 2);
      t.ctx.fill();
      t.ctx.fillStyle = t.tone('#8fae72');
      t.under((at) => dune(at) - 1.6 - 1.4 * t.noise(at / 6, 5), 0.4, 2);
      t.ctx.fill();
      if (t.rand(n, 6) < 0.6) lighthouse(t, x + half * 0.3, -dune(x + half * 0.3) + 1, 3.8);
      for (let k = 0; k < 6; k++) house(t, north, n * 8 + k, x - half * 0.5 + k * 7, -dune(x - half * 0.5 + k * 7) + 1.4, 3.6);
    });
  },
};

/** Trockengefallenes Watt: glänzender Schlick mit gewundenen Prielen */
const mudflats: Layer = {
  id: 2, parallax: 0.05, base: 38, up: 3, down: 60, haze: 0.2,
  paint(t) {
    const { ctx } = t;
    const mud = ctx.createLinearGradient(0, -2, 0, 34);
    mud.addColorStop(0, t.tone('#d3d0ba'));
    mud.addColorStop(1, t.tone('#b3a888'));
    ctx.fillStyle = mud;
    t.under((x) => 1.2 * t.noise(x / 30, 1), t.down, 3);
    ctx.fill();
    // Nasse Spiegel
    ctx.fillStyle = t.tone('#d3e4e8', 0.75);
    ctx.beginPath();
    t.each(17, 30, (n, x) => {
      const y = 2 + 24 * t.rand(n, 2);
      const w = 6 + 15 * t.rand(n, 3);
      ctx.moveTo(x + w, y);
      ctx.ellipse(x, y, w, 0.5 + 0.05 * y, 0, 0, Math.PI * 2);
    });
    ctx.fill();
    t.each(150, 90, (n, x) => {
      const at = (v: number) => x + 70 * t.rand(n, 4) + Math.sin(v * 7 + n) * (8 + 22 * v) - v * 20;
      for (const [grow, color] of [[1.5, '#8a8570'], [0, '#a9cfdd']] as const) {
        ctx.fillStyle = t.tone(color);
        ctx.beginPath();
        for (let k = 0; k <= 20; k++) ctx.lineTo(at(k / 20) - (0.6 + 5 * (k / 20)) - grow, (k / 20) * 40);
        for (let k = 20; k >= 0; k--) ctx.lineTo(at(k / 20) + (0.6 + 5 * (k / 20)) + grow * 0.4, (k / 20) * 40);
        ctx.fill();
      }
    });
  },
};

/** Grüner Deich mit Schafen, dahinter Dächer */
const dike: Layer = {
  id: 3, parallax: 0.09, base: 23, up: 48, down: 70, haze: 0.14,
  paint(t) {
    t.each(330, 60, (n, x) => {
      if (t.rand(n, 1) < 0.5) lighthouse(t, x + 100 * t.rand(n, 2), -5, 6.4);
    });
    const top = (x: number) => 7 + 0.8 * t.noise(x / 80, 3);
    const g = t.ctx.createLinearGradient(0, -8, 0, 10);
    g.addColorStop(0, t.tone('#a9d06c'));
    g.addColorStop(1, t.tone('#6f9f4e'));
    t.ctx.fillStyle = g;
    t.under(top);
    t.ctx.fill();
    t.ctx.strokeStyle = t.tone('#d9d6bd');
    t.ctx.lineWidth = 1.1;
    t.ctx.beginPath();
    t.ctx.moveTo(t.from, 5);
    t.ctx.lineTo(t.to, 5);
    t.ctx.stroke();
    t.each(95, 40, (n, x) => t.rand(n, 4) < 0.7 && sheep(t, x + 40 * t.rand(n, 5), -3, 14, n));
  },
};

/** Blühende Heide mit Birken, Wacholder und Schnucken */
const heather: Layer = {
  id: 3, parallax: 0.13, base: 19, up: 40, down: 62, haze: 0.18,
  paint(t) {
    const top = (x: number) => 3 + 7 * t.noise(x / 110, 1);
    const g = t.ctx.createLinearGradient(0, -9, 0, 30);
    g.addColorStop(0, t.tone('#b48bb8'));
    g.addColorStop(1, t.tone('#93709c'));
    t.ctx.fillStyle = g;
    t.under(top);
    t.ctx.fill();
    for (const [color, channel, share] of [['#c9a3c8', 2, 0.4], ['#8f9a5c', 4, 0.3], ['#7d5f8c', 6, 0.36]] as const) {
      const spot = patches(t, share, 30, channel);
      t.ctx.fillStyle = t.tone(color, 0.7);
      t.ctx.beginPath();
      t.each(5, 10, (n, x) => {
        for (let d = 2; d < 44; d += 3.2) if (spot(x, d)) t.ctx.rect(x + 3 * t.rand(n * 16 + d, 8), -top(x) + d, 5.5, 1.7);
      });
      t.ctx.fill();
    }
    // Sandweg
    t.ctx.strokeStyle = t.tone('#e8d8b4');
    t.ctx.lineWidth = 1.7;
    t.ctx.beginPath();
    for (let x = t.from - 4; x <= t.to + 4; x += 4) t.ctx.lineTo(x, -top(x) + 11 + 7 * t.noise(x / 70, 9));
    t.ctx.stroke();
    wood(t, (x) => top(x) + 4, { kind: 'birch', second: 'pine', share: 0.4, size: 7, deepest: 5, at: (x) => t.noise(x / 34, 10) < 0.42 });
    t.ctx.fillStyle = t.tone('#3f6048');
    t.ctx.beginPath();
    t.each(13, 10, (n, x) => {
      if (t.rand(n, 11) > 0.5) return;
      const y = -top(x) + 4 + 22 * t.rand(n, 12);
      t.ctx.ellipse(x, y - 4, 1.7, 4.6, 0, 0, Math.PI * 2);
      t.ctx.closePath();
    });
    t.ctx.fill();
    t.each(230, 50, (n, x) => t.rand(n, 13) < 0.7 && sheep(t, x, -top(x) + 13, 18, n));
  },
};

/** Der Fluss zwischen den Tafelbergen, mit Wiesen und Dörfern am Ufer */
const river: Layer = {
  id: 5, parallax: 0.18, base: 13, up: 44, down: 48, haze: 0.14,
  paint(t) {
    const bank = (x: number) => 6 + 9 * t.noise(x / 70, 1);
    t.ctx.fillStyle = t.tone('#8fb563');
    t.under(bank);
    t.ctx.fill();
    wood(t, (x) => bank(x) + 5, { kind: 'leaf', second: 'fir', share: 0.35, size: 6, deepest: 9, at: (x) => t.noise(x / 50, 2) < 0.62 });
    t.each(260, 70, (n, x) => t.rand(n, 3) < 0.7 && village(t, middle, n, x + 60 * t.rand(n, 4), () => 0, 5.6, 9));
    const g = t.ctx.createLinearGradient(0, 1, 0, 14);
    g.addColorStop(0, t.tone('#bfd9dc', 1, -0.05));
    g.addColorStop(1, t.tone('#6fa3b4', 1, -0.05));
    t.box(g as unknown as string, t.from, 1.5, t.to - t.from, 12);
    t.ctx.strokeStyle = t.tone('#f4fbfb', 0.7);
    t.ctx.lineWidth = 0.6;
    t.ctx.beginPath();
    t.each(8, 10, (n, x) => {
      const y = 3 + 9 * t.rand(n, 5);
      t.ctx.moveTo(x, y);
      t.ctx.lineTo(x + 3 + 7 * t.rand(n, 6), y);
    });
    t.ctx.stroke();
    t.box(t.tone('#7fa858'), t.from, 13, t.to - t.from, t.down);
  },
};

/** Solarfeld: blaue Tische in schrägen Reihen */
const solar = (t: Pane, x: number, y: number, wide: number) => {
  for (let k = 0; k < 4; k++) {
    const at = y + k * 2.6;
    t.poly(t.tone('#34567f'), [[x - k * 1.4, at], [x + wide - k * 1.4, at], [x + wide - k * 1.4 - 0.9, at + 1.7], [x - k * 1.4 - 0.9, at + 1.7]]);
    t.box(t.tone('#a9cbe6', 0.8), x - k * 1.4, at, wide, 0.4);
  }
};

export const VISTAS: Record<RegionId, Vista> = {
  kueste: [
    sea(60, 38),
    turbines({ id: 1, parallax: 0.02, base: 60, every: 640, chance: 0.6, count: 7, tall: 30, haze: 0.5 }),
    islands,
    ships(57),
    mudflats,
    dike,
    row({ id: 4, parallax: 0.15, base: 15, haze: 0.12, land: 'marsh', field: [46, 6], groves: { kind: 'leaf', share: 0.3, size: 6, tall: 9 }, villages: { style: north, every: 330, chance: 0.75, size: 6 } }),
    turbines({ id: 2, parallax: 0.2, base: 10, every: 760, chance: 0.5, count: 3, tall: 104, haze: 0.12 }),
    row({ id: 5, parallax: 0.26, base: 5, haze: 0.04, land: 'marsh', field: [80, 9], groves: { kind: 'leaf', share: 0.2, size: 8, tall: 9 } }),
  ],
  seen: [
    row({ id: 1, parallax: 0.03, base: 44, haze: 0.52, land: 'mixed', field: [50, 3], groves: { kind: 'pine', share: 0.8, size: 4, tall: 7 }, lakes: { every: 260, chance: 0.6, half: 90 } }),
    row({ id: 2, parallax: 0.07, base: 34, haze: 0.34, land: 'mixed', field: [60, 4], groves: { kind: 'pine', second: 'leaf', share: 0.62, size: 5.5, tall: 10 }, lakes: { every: 230, chance: 0.85, half: 100 }, villages: { style: north, every: 380, chance: 0.6, size: 4.6 } }),
    turbines({ id: 1, parallax: 0.07, base: 33, every: 900, chance: 0.3, count: 4, tall: 62, haze: 0.4 }),
    row({
      id: 3, parallax: 0.13, base: 21, haze: 0.18, land: 'mixed', field: [70, 6], groves: { kind: 'leaf', second: 'pine', share: 0.55, size: 7.5, tall: 13 }, lakes: { every: 300, chance: 1, half: 130 },
      extra: (t) => t.each(64, 20, (n, x) => t.rand(n, 60) < 0.4 && sail(t, x, 12 + 3 * t.rand(n, 61), 8 + 4 * t.rand(n, 62))),
    }),
    row({ id: 4, parallax: 0.24, base: 6, haze: 0.06, land: 'mixed', field: [90, 9], groves: { kind: 'birch', second: 'pine', share: 0.42, size: 9, tall: 13 }, villages: { style: north, every: 620, chance: 0.6, size: 8 } }),
  ],
  heide: [
    hills({ id: 1, parallax: 0.03, base: 42, up: 40, haze: 0.56, shape: rolling(300, 26), land: 'sandy', field: [50, 4], trees: { kind: 'pine', size: 4 }, woods: 0.75, mist: 0.1 }),
    row({ id: 2, parallax: 0.07, base: 32, haze: 0.34, land: 'sandy', field: [56, 4], groves: { kind: 'pine', second: 'birch', share: 0.5, size: 5.5, tall: 10 }, villages: { style: north, every: 340, chance: 0.7, size: 4.8 } }),
    turbines({ id: 1, parallax: 0.07, base: 31, every: 700, chance: 0.45, count: 4, tall: 66, haze: 0.4 }),
    heather,
    row({ id: 4, parallax: 0.24, base: 5, haze: 0.05, land: 'sandy', field: [90, 9], groves: { kind: 'pine', second: 'birch', share: 0.44, size: 9, tall: 14 }, villages: { style: north, every: 700, chance: 0.5, size: 8 } }),
  ],
  brandenburg: [
    hills({ id: 1, parallax: 0.03, base: 44, up: 34, haze: 0.58, shape: rolling(340, 20), land: 'sandy', field: [50, 4], trees: { kind: 'pine', size: 4 }, woods: 0.88, mist: 0.12 }),
    turbines({ id: 1, parallax: 0.045, base: 40, every: 420, chance: 0.7, count: 6, tall: 46, haze: 0.5 }),
    row({ id: 2, parallax: 0.065, base: 35, haze: 0.36, land: 'sandy', field: [70, 4], groves: { kind: 'pine', share: 0.68, size: 5.5, tall: 11 }, lakes: { every: 520, chance: 0.6, half: 80 } }),
    row({
      id: 3, parallax: 0.12, base: 22, haze: 0.2, land: 'sandy', field: [90, 6], groves: { kind: 'pine', second: 'birch', share: 0.5, size: 7.5, tall: 14 }, villages: { style: north, every: 420, chance: 0.75, size: 6 },
      extra: (t) => t.each(360, 110, (n, x) => t.rand(n, 60) < 0.6 && solar(t, x + 90 * t.rand(n, 61), 9, 90)),
    }),
    turbines({ id: 2, parallax: 0.12, base: 22, every: 980, chance: 0.5, count: 4, tall: 96, haze: 0.22 }),
    row({ id: 4, parallax: 0.24, base: 6, haze: 0.05, land: 'sandy', field: [110, 9], groves: { kind: 'pine', second: 'birch', share: 0.5, size: 9.5, tall: 17 } }),
  ],
  teuto: [
    hills({ id: 1, parallax: 0.035, base: 42, up: 90, haze: 0.66, shape: longRidge(74), land: 'mixed', field: [40, 6], trees: { kind: 'leaf', size: 4.5 }, woods: 0.9, mist: 0.4 }),
    hills({
      id: 2, parallax: 0.08, base: 30, up: 100, haze: 0.42, shape: longRidge(82), land: 'mixed', field: [44, 7], trees: { kind: 'leaf', second: 'fir', share: 0.4, size: 5.5 }, woods: 0.86, mist: 0.34,
      extra: (t, crest) => t.each(900, 40, (n, x) => { const at = x + 400 * t.rand(n, 60); castle(t, at, -crest(at) + 3, 4.4); }),
    }),
    hills({ id: 3, parallax: 0.16, base: 16, up: 60, haze: 0.2, shape: rolling(190, 44), land: 'mixed', field: [50, 8], trees: { kind: 'leaf', second: 'fir', share: 0.3, size: 7.5 }, woods: 0.42, villages: { style: middle, every: 300, chance: 0.8, size: 6.4 }, mist: 0.14 }),
    hills({ id: 4, parallax: 0.27, base: 3, up: 46, haze: 0.06, shape: rolling(170, 30), land: 'mixed', field: [80, 10], trees: { kind: 'leaf', size: 10 }, woods: 0.36, mist: 0 }),
  ],
  harz: [
    hills({
      id: 1, parallax: 0.03, base: 44, up: 215, haze: 0.62, shape: block(420, 190), land: 'meadow', field: [40, 8], trees: { kind: 'fir', second: 'dead', share: 0.3, size: 4.5 }, woods: 0.93, mist: 0.5,
      // Der Sendemast auf der kahlen Kuppe ist weithin zu sehen.
      extra: (t, crest) => t.each(1100, 60, (n) => {
        let top = n * 1100;
        for (let x = n * 1100; x < (n + 1) * 1100; x += 12) if (crest(x) > crest(top)) top = x;
        const y = -crest(top) + 2;
        t.box(t.tone('#e9e4da'), top - 7, y - 5, 14, 5);
        t.box(t.tone('#c4473a'), top - 0.9, y - 24, 1.8, 19);
        for (const k of [0, 2]) t.box(t.tone('#f4f1ea'), top - 0.9, y - 12 - k * 5, 1.8, 5);
      }),
    }),
    hills({ id: 2, parallax: 0.075, base: 32, up: 165, haze: 0.4, shape: block(330, 136), land: 'meadow', field: [40, 8], trees: { kind: 'fir', second: 'dead', share: 0.36, size: 6 }, woods: 0.88, mist: 0.42 }),
    hills({ id: 3, parallax: 0.14, base: 19, up: 78, haze: 0.2, shape: rolling(210, 58), land: 'mixed', field: [50, 8], trees: { kind: 'leaf', second: 'fir', share: 0.5, size: 7.5 }, woods: 0.5, villages: { style: middle, every: 320, chance: 0.8, size: 6.4 }, mist: 0.16 }),
    row({ id: 4, parallax: 0.2, base: 10, haze: 0.1, land: 'mixed', field: [70, 9], groves: { kind: 'leaf', share: 0.2, size: 8, tall: 8 } }),
    train(0.2, 10),
    hills({ id: 5, parallax: 0.28, base: 0, up: 40, haze: 0.05, shape: rolling(200, 22), land: 'mixed', field: [80, 10], trees: { kind: 'leaf', second: 'fir', share: 0.5, size: 10 }, woods: 0.32, mist: 0 }),
  ],
  sachsen: [
    hills({ id: 1, parallax: 0.03, base: 40, up: 110, haze: 0.72, shape: rolling(240, 84), land: 'mixed', field: [40, 6], trees: { kind: 'fir', size: 4.5 }, woods: 0.7, mist: 0.4 }),
    tables({ id: 2, parallax: 0.07, base: 30, range: { layer: 1, gap: 330, tall: 170, haze: 0.46 } }),
    tables({ id: 3, parallax: 0.13, base: 20, range: { layer: 2, gap: 420, tall: 190, haze: 0.2 } }),
    river,
    steamer(0.18, 13),
    hills({ id: 6, parallax: 0.28, base: 0, up: 46, haze: 0.05, shape: rolling(200, 26), land: 'mixed', field: [80, 10], trees: { kind: 'fir', second: 'leaf', share: 0.5, size: 9.5 }, woods: 0.5, mist: 0 }),
  ],
  thueringen: THUERINGEN,
  rhoen: [
    hills({ id: 1, parallax: 0.035, base: 44, up: 175, haze: 0.7, shape: domes(360, 150), land: 'meadow', field: [44, 9], trees: { kind: 'leaf', size: 4.5 }, woods: 0.45, bald: 26, mist: 0.36 }),
    hills({ id: 2, parallax: 0.08, base: 30, up: 150, haze: 0.44, shape: domes(350, 118), land: 'meadow', field: [40, 9], trees: { kind: 'leaf', second: 'fir', share: 0.3, size: 5.5 }, woods: 0.42, bald: 30, mist: 0.28 }),
    hills({ id: 3, parallax: 0.16, base: 15, up: 96, haze: 0.2, shape: domes(320, 66), land: 'meadow', field: [46, 9], trees: { kind: 'leaf', second: 'fir', share: 0.35, size: 7.5 }, woods: 0.38, bald: 18, villages: { style: middle, every: 320, chance: 0.75, size: 6.4 }, mist: 0.14 }),
    hills({ id: 4, parallax: 0.27, base: 2, up: 50, haze: 0.05, shape: rolling(200, 34), land: 'meadow', field: [80, 10], trees: { kind: 'leaf', size: 10 }, woods: 0.32, mist: 0 }),
  ],
  eifel: [
    hills({ id: 1, parallax: 0.035, base: 44, up: 130, haze: 0.66, shape: cones(230, 88), land: 'meadow', field: [44, 8], trees: { kind: 'leaf', size: 4.5 }, woods: 0.6, mist: 0.36 }),
    hills({ id: 2, parallax: 0.08, base: 31, up: 135, haze: 0.42, shape: cones(270, 92), land: 'meadow', field: [44, 8], trees: { kind: 'leaf', second: 'fir', share: 0.35, size: 6 }, woods: 0.58, mist: 0.26,
      extra: (t, crest) => t.each(540, 60, (n) => {
        const at = (n * 2 + 0.5 + 0.5 * (t.rand(n * 2, 30) - 0.5)) * 270;
        if (t.rand(n * 2, 34) >= 0.2 && t.rand(n, 60) < 0.7) castle(t, at, -crest(at) + 4, 4.6);
      }),
    }),
    row({
      id: 3, parallax: 0.15, base: 19, haze: 0.2, land: 'meadow', field: [54, 8], groves: { kind: 'leaf', second: 'fir', share: 0.42, size: 7.5, tall: 13 }, villages: { style: middle, every: 390, chance: 0.75, size: 6.2 },
      // Maare: kreisrunde Seen, die in einem bewaldeten Ringwall liegen
      extra: (t) => t.each(340, 130, (n, x0) => {
        if (t.rand(n, 61) > 0.72) return;
        const x = x0 + 120 * t.rand(n, 62);
        const half = 42 + 22 * t.rand(n, 63);
        const ring = (at: number) => { const v = 1 - ((at - x) / (half * 1.45)) ** 2; return v > 0 ? 9 * Math.sqrt(v) : -40; };
        t.ctx.fillStyle = t.tone('#5f8f50');
        t.ctx.beginPath();
        t.ctx.ellipse(x, 9, half * 1.45, 18, 0, 0, Math.PI * 2);
        t.ctx.fill();
        wood(t, ring, { kind: 'leaf', second: 'fir', share: 0.3, size: 6.5, deepest: 8, at: (at) => ring(at) > 0 });
        lake(t, x, 11, half, 8, n);
      }),
    }),
    hills({ id: 4, parallax: 0.27, base: 2, up: 46, haze: 0.05, shape: rolling(190, 30), land: 'meadow', field: [80, 10], trees: { kind: 'leaf', size: 10 }, woods: 0.36, mist: 0 }),
  ],
  bayerwald: BAYERWALD,
  alb: [
    hills({ id: 1, parallax: 0.035, base: 42, up: 160, haze: 0.66, shape: scarp(136, 240), land: 'mixed', field: [46, 7], trees: { kind: 'leaf', size: 4.5 }, woods: 0.82, mist: 0.4 }),
    hills({
      id: 2, parallax: 0.08, base: 30, up: 150, haze: 0.4, shape: scarp(120, 230), land: 'mixed', field: [44, 7], trees: { kind: 'leaf', second: 'fir', share: 0.2, size: 5.5 }, woods: 0.8, mist: 0.28,
      // Helle Kalkfelsen ragen dicht unter der Kante aus dem Buchenwald.
      extra: (t, crest) => t.each(19, 20, (n, x) => {
        const h = crest(x);
        if (h < 80 || t.rand(n, 60) > 0.55) return;
        const w = 4 + 6 * t.rand(n, 61);
        const tall = 8 + 12 * t.rand(n, 62);
        const y = -h + 3 + 5 * t.rand(n, 63);
        t.poly(t.tone('#efe8d6', 1, -0.08), [[x - w, y + tall], [x - w * 0.8, y + 2], [x - w * 0.1, y], [x + w * 0.7, y + 1.5], [x + w, y + tall * 0.8]]);
        t.poly(t.tone('#8f94a0', 0.6), [[x - w, y + tall], [x - w * 0.8, y + 2], [x - w * 0.3, y + 1], [x - w * 0.4, y + tall * 0.9]]);
      }),
    }),
    hills({
      id: 3, parallax: 0.15, base: 16, up: 130, haze: 0.2, land: 'mixed', field: [48, 8], trees: { kind: 'leaf', second: 'fir', share: 0.2, size: 7.5 }, woods: 0.42, mist: 0.14,
      // Einzelne Kegelberge vor dem Trauf, auf manchen steht eine Burg.
      shape: (t) => (x) => {
        const n = Math.floor(x / 520);
        const d = Math.abs(x - (n + 0.3 + 0.4 * t.rand(n, 64)) * 520);
        return 34 * t.noise(x / 150, 30) + 68 * (0.55 + 0.45 * t.rand(n, 65)) * Math.exp(-((d / 62) ** 2));
      },
      villages: { style: south, every: 300, chance: 0.75, size: 6.4 },
      extra: (t, crest) => t.each(520, 60, (n) => {
        const at = (n + 0.3 + 0.4 * t.rand(n, 64)) * 520;
        if (t.rand(n, 66) < 0.65) castle(t, at, -crest(at) + 5, 6);
      }),
    }),
    hills({ id: 4, parallax: 0.27, base: 2, up: 46, haze: 0.05, shape: rolling(200, 30), land: 'mixed', field: [80, 10], trees: { kind: 'leaf', size: 10 }, woods: 0.34, mist: 0 }),
  ],
  schwarzwald: [
    hills({ id: 1, parallax: 0.025, base: 48, up: 240, haze: 0.74, shape: massif(330, 205), land: 'meadow', field: [40, 8], trees: { kind: 'fir', size: 4.5 }, woods: 0.92, mist: 0.6 }),
    hills({ id: 2, parallax: 0.055, base: 38, up: 200, haze: 0.54, shape: massif(270, 165), land: 'meadow', field: [40, 8], trees: { kind: 'fir', size: 5.5 }, woods: 0.88, mist: 0.6 }),
    hills({ id: 3, parallax: 0.1, base: 26, up: 150, haze: 0.33, shape: massif(230, 118), land: 'meadow', field: [40, 9], trees: { kind: 'fir', size: 7 }, woods: 0.78, mist: 0.5 }),
    hills({
      id: 4, parallax: 0.17, base: 13, up: 104, haze: 0.16, shape: massif(200, 72), land: 'meadow', field: [44, 9], trees: { kind: 'fir', size: 9 }, woods: 0.62, villages: { style: alpine, every: 420, chance: 0.6, size: 6.6 }, mist: 0.24,
      // Einzelne Höfe mit tief gezogenem Dach
      extra: (t, crest) => t.each(120, 30, (n, x) => {
        if (t.rand(n, 60) > 0.55) return;
        const y = -crest(x) + 20 + 14 * t.rand(n, 61);
        t.box(t.tone('#8a603f'), x - 6, y - 5, 12, 5);
        t.box(t.tone('#f0e8d8'), x - 6, y - 2, 12, 2.4);
        t.poly(t.tone('#5a4436'), [[x - 8.5, y - 3], [x - 4, y - 11], [x + 4, y - 11], [x + 8.5, y - 3]]);
        t.poly(t.tone('#8a6a50'), [[x + 1, y - 3], [x + 1, y - 11], [x + 4, y - 11], [x + 8.5, y - 3]]);
      }),
    }),
    hills({ id: 5, parallax: 0.28, base: 1, up: 58, haze: 0.04, shape: massif(190, 34), land: 'meadow', field: [80, 10], trees: { kind: 'fir', size: 11 }, woods: 0.55, mist: 0 }),
  ],
  alpen: [
    peaks({ id: 1, parallax: 0.03, base: 40, gap: 380, tall: 390, haze: 0.5, snow: 0.46, trees: 0 }),
    peaks({ id: 2, parallax: 0.07, base: 30, gap: 290, tall: 290, haze: 0.3, snow: 0.6, trees: 0.26 }),
    peaks({ id: 3, parallax: 0.13, base: 20, gap: 250, tall: 170, haze: 0.18, snow: 2, trees: 0.6 }),
    hills({
      id: 4, parallax: 0.2, base: 9, up: 66, haze: 0.1, shape: rolling(210, 40), land: 'meadow', field: [50, 9], trees: { kind: 'fir', size: 8 }, woods: 0.42, villages: { style: alpine, every: 330, chance: 0.75, size: 7 }, mist: 0.1,
      // Seen des Voralpenlands
      extra: (t, crest) => t.each(560, 120, (n, x) => { if (t.rand(n, 60) < 0.75) lake(t, x + 100 * t.rand(n, 61), -crest(x + 100 * t.rand(n, 61)) + 22, 74, 5.5, n); }),
    }),
    hills({ id: 5, parallax: 0.29, base: 0, up: 42, haze: 0.03, shape: rolling(200, 24), land: 'meadow', field: [80, 10], trees: { kind: 'fir', size: 10.5 }, woods: 0.36, mist: 0 }),
  ],
};

export const SKY_LIFE: readonly Live[] = [balloons];
