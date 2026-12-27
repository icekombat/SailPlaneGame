import { smoothstep } from '../../core/math';
import { css, mix } from '../palette';
import { fields, hedges, lake, mist, relief, swing, wood, type Fields, type Tree } from './brush';
import type { Crest, Pane } from './pane';
import type { Layer } from './panorama';
import { house, STYLES, village, type Style } from './places';
import { below } from './ranges';

export interface Row {
  id: number;
  parallax: number;
  base: number;
  haze: number;
  land: Fields;
  field: readonly [wide: number, deep: number];
  /** Wäldchen und Baumzeilen: Anteil und Größe einer Krone */
  groves: { kind: Tree; second?: Tree; share: number; size: number; tall: number };
  villages?: { style: Style; every: number; chance: number; size: number };
  lakes?: { every: number; chance: number; half: number };
  extra?(t: Pane, crest: Crest): void;
}

/** Ein Gehöft: Scheune, Wohnhaus und ein paar alte Bäume */
export function farmstead(t: Pane, style: Style, id: number, x: number, y: number, u: number): void {
  const tree = { kind: 'leaf' as Tree, size: u * 0.95, deepest: u, at: () => true };
  wood(t, (at) => (Math.abs(at - x + u * 1.6) < u * 1.3 || Math.abs(at - x - u * 2.6) < u ? u * 1.4 - y : -999), tree);
  // Lange Scheune mit großem Dach
  t.box(t.tone('#8a5e42'), x - u * 0.2, y - u * 0.55, u * 2.1, u * 0.55);
  t.poly(t.tone(id % 2 ? '#6b5f4c' : '#80483a'), [[x - u * 0.45, y - u * 0.45], [x + u * 0.15, y - u * 1.35], [x + u * 1.55, y - u * 1.35], [x + u * 2.15, y - u * 0.45]]);
  house(t, style, id, x - u * 0.9, y + u * 0.25, u * 0.9);
  t.box(t.tone('#3f6b3c', 0.9), x - u * 2.4, y + u * 0.2, u * 4.6, u * 0.18);
}

/** Eine Reihe flaches Land: Felder, Wäldchen, Dörfer und Seen */
export function row(r: Row): Layer {
  return {
    ...r,
    up: 46,
    down: below(r.base) + 16,
    paint(t) {
      const wet: Array<readonly [number, number]> = [];
      const pools: Array<readonly [at: number, deep: number, half: number, n: number]> = [];
      const l = r.lakes;
      if (l) t.each(l.every, l.half * 1.4, (n, x) => {
        if (t.rand(n, 50) > l.chance) return;
        const half = l.half * (0.6 + 0.6 * t.rand(n, 51));
        const at = x + l.every * 0.4 * t.rand(n, 52);
        pools.push([at, 4 + half * 0.045, half, n]);
        wet.push([at - half, at + half]);
      });
      // Sanfte Bodenwellen, am Wasser läuft das Land flach aus.
      const tall = 3 + r.field[1] * 0.55;
      const crest: Crest = (x) => {
        let flat = 1;
        for (const [a, b] of wet) flat = Math.min(flat, Math.max(smoothstep(0, 40, a - x), smoothstep(0, 40, x - b)));
        return tall * smoothstep(0.2, 0.85, t.noise(x / 150, 32) * 0.75 + t.noise(x / 47, 33) * 0.25) * flat;
      };
      t.ctx.fillStyle = t.tone('#97ba68');
      t.under(crest);
      t.ctx.fill();
      fields(t, crest, r.land, r.field[0], r.field[1], 0, t.down);
      relief(t, crest, 0.3, 0.6);
      for (const [at, deep, half, n] of pools) lake(t, at, deep + 2.5, half, deep, n);
      const g = r.groves;
      // Ein Wäldchen ist in der Mitte am höchsten und läuft zum Rand hin aus.
      const lump: Crest = (x) => g.tall * smoothstep(0.02, 0.2, t.noise(x / (60 + g.size * 10), 53) - (1 - g.share)) * (0.55 + 0.7 * t.noise(x / (g.size * 2.4), 34)) - 1;
      wood(t, (x) => lump(x) + crest(x), { ...g, at: (x, d) => lump(x) > 0 && d <= lump(x) + 1, deepest: g.tall * 1.3 });
      hedges(t, crest, -1, g.size * 0.75, 0.3, g.kind);
      // Knicks, die den geschwungenen Rainen folgen
      for (const border of [1, 2]) {
        const at = r.field[1] * (border === 1 ? 1 : 2.35);
        hedges(t, (x) => crest(x) - swing(t, border, x, r.field[1]), at, g.size * (0.55 + 0.18 * border), border === 1 ? 0.38 : 0.3, g.kind);
      }
      const style = r.villages?.style ?? STYLES.middle;
      t.each(190, 60, (n, x) => {
        const at = x + 110 * t.rand(n, 36);
        if (t.rand(n, 35) > 0.34 || wet.some(([a, b]) => at > a - 30 && at < b + 30)) return;
        farmstead(t, style, n * 8 + 3, at, 1.5 - crest(at) + r.field[1] * (0.3 + 1.1 * t.rand(n, 37)), g.size * 0.72);
      });
      const v = r.villages;
      if (v) t.each(v.every, 90, (n, x) => {
        const at = x + v.every * 0.4 * t.rand(n, 55);
        if (t.rand(n, 54) < v.chance && !wet.some(([a, b]) => at > a - 12 && at < b + 12)) village(t, v.style, n, at, (hx) => 1.5 - crest(hx), v.size, 11);
      });
      r.extra?.(t, crest);
      // Über dem flachen Land flimmert die Luft am hellsten ganz hinten.
      mist(t, 7 + tall, 0.12 + 0.2 * r.haze);
    },
  };
}

/** Kleine Quellwolken, die sich bis zum Horizont staffeln */
export const FAR_CLOUDS: Layer = {
  id: 0,
  parallax: 0.012,
  base: 40,
  up: 300,
  down: 0,
  haze: 0,
  paint(t) {
    const { ctx, p } = t;
    for (const [level, y, gap, size, haze] of [[0, 54, 60, 8, 0.72], [1, 96, 128, 16, 0.58], [2, 160, 250, 27, 0.42]] as const) {
      t.each(gap, size * 4, (n, x) => {
        const id = n * 8 + level;
        if (t.rand(id, 1) > 0.58) return;
        const cx = x + gap * 0.6 * t.rand(id, 2);
        const w = size * (0.8 + 1.1 * t.rand(id, 3));
        const base = -y - size * 1.6 * t.rand(id, 4);
        ctx.save();
        ctx.beginPath();
        ctx.rect(cx - w * 2, base - w * 2, w * 4, w * 2);
        ctx.clip();
        const g = ctx.createLinearGradient(0, base - w * 0.9, 0, base);
        g.addColorStop(0, css(mix(p.cloudLight, p.skyLow, haze)));
        g.addColorStop(0.55, css(mix(mix(p.cloudLight, p.cloudShade, 0.25), p.skyLow, haze)));
        g.addColorStop(1, css(mix(mix(p.cloudShade, p.cloudLight, 0.3), p.skyLow, haze)));
        ctx.fillStyle = g;
        ctx.beginPath();
        for (let k = 0; k < 9; k++) {
          const u = k / 4 - 1;
          const r = w * (0.2 + 0.26 * (1 - u * u) + 0.12 * t.rand(id * 16 + k, 5));
          const bx = cx + u * w * 1.05;
          const by = base - r * (0.25 + 0.5 * t.rand(id * 16 + k, 6)) - w * 0.16 * (1 - u * u);
          ctx.moveTo(bx + r, by);
          ctx.arc(bx, by, r, 0, Math.PI * 2);
        }
        ctx.fill();
        ctx.restore();
      });
    }
  },
};
