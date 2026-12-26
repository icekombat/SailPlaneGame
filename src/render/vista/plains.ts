import { smoothstep } from '../../core/math';
import { css, mix } from '../palette';
import { fields, hedges, lake, mist, wood, type Fields, type Tree } from './brush';
import type { Crest, Pane } from './pane';
import type { Layer } from './panorama';
import { village, type Style } from './places';
import { below } from './ranges';

const FLAT: Crest = () => 0;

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
  extra?(t: Pane): void;
}

/** Eine Reihe flaches Land: Felder, Wäldchen, Dörfer und Seen */
export function row(r: Row): Layer {
  return {
    ...r,
    up: 46,
    down: below(r.base) + 16,
    paint(t) {
      t.box(t.tone('#97ba68'), t.from, 0, t.to - t.from, t.down);
      fields(t, FLAT, r.land, r.field[0], r.field[1], 0, t.down);
      const wet: Array<readonly [number, number]> = [];
      const l = r.lakes;
      if (l) t.each(l.every, l.half * 1.4, (n, x) => {
        if (t.rand(n, 50) > l.chance) return;
        const half = l.half * (0.6 + 0.6 * t.rand(n, 51));
        const deep = 4 + half * 0.045;
        const at = x + l.every * 0.4 * t.rand(n, 52);
        lake(t, at, deep + 2.5, half, deep, n);
        wet.push([at - half, at + half]);
      });
      const g = r.groves;
      // Ein Wäldchen ist in der Mitte am höchsten und läuft zum Rand hin aus.
      const lump: Crest = (x) => g.tall * smoothstep(0.02, 0.2, t.noise(x / (60 + g.size * 10), 53) - (1 - g.share)) - 1;
      wood(t, lump, { ...g, at: (x, d) => lump(x) > 0 && d <= lump(x) + 1, deepest: g.tall });
      hedges(t, FLAT, -1, g.size * 0.75, 0.42, g.kind);
      hedges(t, FLAT, r.field[1] * 0.95, g.size * 0.85, 0.36, g.kind);
      const v = r.villages;
      if (v) t.each(v.every, 90, (n, x) => {
        const at = x + v.every * 0.4 * t.rand(n, 55);
        if (t.rand(n, 54) < v.chance && !wet.some(([a, b]) => at > a - 12 && at < b + 12)) village(t, v.style, n, at, () => 1.5, v.size, 11);
      });
      r.extra?.(t);
      // Über dem flachen Land flimmert die Luft am hellsten ganz hinten.
      mist(t, 6, 0.1);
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
