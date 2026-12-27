import { smoothstep } from '../../core/math';
import { hash } from '../../core/random';
import { css, mix } from '../palette';
import { drawTables, type TableRange } from '../tables';
import { fields, mist, patches, relief, rim, SEEN, wood, type Fields, type Tree } from './brush';
import type { Crest, Pane } from './pane';
import type { Layer } from './panorama';
import { village, type Style } from './places';

/** Kammlinie einer Reihe. Sie hängt nur an Zufall und Ort, nie am Streifen. */
export type Shape = (t: Pane) => Crest;

/** Kammlinien werden sehr oft gefragt, also einmal je Einheit berechnet. */
function memo(t: Pane, crest: Crest): Crest {
  const from = Math.floor(t.from) - 260;
  const size = Math.ceil(t.to - t.from) + 520;
  const list = new Float32Array(size + 1).fill(NaN);
  const at = (i: number) => (Number.isNaN(list[i]) ? (list[i] = crest(from + i)) : list[i]);
  return (x) => {
    const k = x - from;
    // Weit draußen wird frisch gerechnet: Ein Gipfelbau sucht seinen Platz über viele Streifen hinweg,
    // und jeder Streifen muss dieselbe Stelle finden, sonst steht er zweimal im Bild.
    if (k < 0 || k >= size - 1) return crest(x);
    const i = Math.floor(k);
    return at(i) + (at(i + 1) - at(i)) * (k - i);
  };
}

/** Sanfte Wellen */
export const rolling = (wide: number, tall: number): Shape => (t) => (x) =>
  tall * (t.noise(x / wide, 30) * 0.66 + t.noise((x / wide) * 2.3, 31) * 0.26 + t.noise((x / wide) * 6, 32) * 0.08);

/** Ein langer, gleichmäßiger Kamm mit einzelnen Durchbrüchen */
export const longRidge = (tall: number): Shape => (t) => (x) => {
  const gap = smoothstep(0.7, 0.86, t.noise(x / 210, 30));
  return tall * (0.72 + 0.3 * (t.noise(x / 170, 31) - 0.5) + 0.12 * (t.noise(x / 48, 32) - 0.5)) * (1 - 0.72 * gap);
};

/** Breite, runde Kuppen, die einzeln in der Landschaft stehen */
export const domes = (gap: number, tall: number): Shape => (t) => (x) => {
  const at = Math.floor(x / gap);
  let top = 0;
  for (let n = at - 2; n <= at + 2; n++) {
    const cx = (n + 0.5 + 0.6 * (t.rand(n, 30) - 0.5)) * gap;
    const half = gap * (0.55 + 0.5 * t.rand(n, 31));
    const d = Math.abs(x - cx) / half;
    if (d < 1) top = Math.max(top, (0.4 + 0.6 * t.rand(n, 32)) * (0.5 + 0.5 * Math.cos(Math.PI * d)) ** 0.8);
  }
  return tall * (top * 0.86 + 0.16 * t.noise(x / (gap * 0.4), 33));
};

/** Hochfläche, die an einer steilen Stufe abbricht */
export const scarp = (tall: number, wide: number): Shape => (t) => (x) => {
  const v = t.noise(x / wide, 30) + 0.1 * (t.noise(x / (wide * 0.2), 31) - 0.5);
  return tall * (0.2 + 0.1 * t.noise(x / 90, 32) + 0.7 * smoothstep(0.4, 0.54, v) + 0.03 * t.noise(x / 24, 33));
};

/** Große bewaldete Rücken, die sich hintereinander schieben */
export const massif = (wide: number, tall: number): Shape => (t) => (x) => {
  const big = t.noise(x / wide, 30);
  return tall * (0.18 + 0.66 * smoothstep(0.12, 0.88, big) + 0.16 * t.noise((x / wide) * 3.1, 31));
};

/** Vereinzelte Vulkankegel über sanftem Land, manche mit eingesunkenem Krater */
export const cones = (gap: number, tall: number): Shape => (t) => (x) => {
  const land = tall * 0.26 * t.noise(x / (gap * 0.8), 33);
  let top = 0;
  const at = Math.floor(x / gap);
  for (let n = at - 1; n <= at + 1; n++) {
    if (t.rand(n, 34) < 0.2) continue;
    const cx = (n + 0.5 + 0.5 * (t.rand(n, 30) - 0.5)) * gap;
    const half = gap * (0.24 + 0.2 * t.rand(n, 31));
    const d = Math.abs(x - cx) / half;
    const h = tall * (0.42 + 0.58 * t.rand(n, 32));
    const crater = t.rand(n, 35) < 0.4 ? 0.2 * Math.exp(-((d / 0.13) ** 2)) : 0;
    if (d < 1.6) top = Math.max(top, h * ((0.5 + 0.5 * Math.cos((Math.PI * d) / 1.6)) ** 1.25 - crater));
  }
  return land + top;
};

/** Ein einziger mächtiger Block, der sich aus dem Vorland hebt */
export const block = (wide: number, tall: number): Shape => (t) => (x) => {
  const v = t.noise(x / wide, 30);
  return tall * (0.1 + 0.62 * smoothstep(0.24, 0.44, v) + 0.2 * smoothstep(0.5, 0.85, v) + 0.1 * t.noise(x / 90, 31));
};

export interface Hills {
  id: number;
  parallax: number;
  base: number;
  up: number;
  haze: number;
  shape: Shape;
  land: Fields;
  /** Breite und Tiefe eines Feldes */
  field: readonly [wide: number, deep: number];
  trees: { kind: Tree; second?: Tree; share?: number; size: number };
  /** Anteil des Waldes am Hang */
  woods: number;
  /** Bis zu dieser Tiefe unter der Kuppe bleibt es offen */
  bald?: number;
  villages?: { style: Style; every: number; chance: number; size: number };
  mist: number;
  extra?(t: Pane, crest: Crest): void;
}

/** Was unter die Grundlinie reicht, damit auch aus großer Höhe keine Lücke zur nächsten Reihe bleibt */
export const below = (base: number) => base * 2.8 + 14;

export function hills(h: Hills): Layer {
  return {
    ...h,
    down: below(h.base),
    paint(t) {
      const crest = memo(t, h.shape(t));
      const { ctx } = t;
      ctx.fillStyle = t.tone('#93b765');
      t.under(crest);
      ctx.fill();
      ctx.save();
      t.under(crest);
      ctx.clip();
      fields(t, crest, h.land, h.field[0], h.field[1], 0, h.up + SEEN);
      ctx.restore();
      const spots = patches(t, h.woods, 70 + h.trees.size * 8);
      wood(t, crest, {
        ...h.trees,
        at: (x, d) => (!h.bald || d > h.bald * (0.5 + t.noise(x / 40, 9)) || crest(x) < h.up * 0.3) && spots(x, d),
      });
      const v = h.villages;
      if (v) t.each(v.every, 80, (n, x) => {
        if (t.rand(n, 34) > v.chance) return;
        // Dörfer liegen im Tal: die tiefste Stelle in der Nähe
        let best = x;
        for (let k = 0; k <= 12; k++) if (crest(x + k * v.every * 0.06) < crest(best)) best = x + k * v.every * 0.06;
        village(t, v.style, n, best, (at) => -crest(at) + v.size * 1.6 + 2, v.size);
      });
      h.extra?.(t, crest);
      relief(t, crest, 1);
      rim(t, crest, 0.16);
      if (h.mist) mist(t, h.up * 0.55, h.mist);
    },
  };
}

export interface Peaks {
  id: number;
  parallax: number;
  base: number;
  gap: number;
  tall: number;
  haze: number;
  /** Ab diesem Anteil der größten Höhe liegt Schnee, darunter wächst ab `trees` Wald */
  snow: number;
  trees: number;
}

/** Schroffe Kette aus einzelnen Gipfeln, rechts im Licht, links im Schatten */
export function peaks(r: Peaks): Layer {
  const { gap, tall } = r;
  return {
    ...r,
    up: tall * 1.12,
    down: below(r.base),
    paint(t) {
      const { ctx, p } = t;
      const peak = (n: number) => ({
        x: (n + 0.5 + 0.55 * (t.rand(n, 30) - 0.5)) * gap,
        tall: tall * (0.42 + 0.58 * t.rand(n, 31)),
        left: gap * (0.75 + 0.5 * t.rand(n, 32)),
        right: gap * (0.7 + 0.5 * t.rand(n, 33)),
      });
      const crest = memo(t, (x) => {
        const at = Math.floor(x / gap);
        let top = 0;
        for (let n = at - 2; n <= at + 2; n++) {
          const k = peak(n);
          const d = Math.abs(x - k.x) / (x < k.x ? k.left : k.right);
          if (d < 1) top = Math.max(top, k.tall * (1 - d) ** 1.12);
        }
        // Zacken im Grat, Schultern und Vorgipfel in den Flanken
        const crag = (1 - Math.abs(2 * t.noise(x / 26, 34) - 1)) * 0.06 + (t.noise(x / 9, 35) - 0.5) * 0.045;
        const shoulder = (t.noise(x / (gap * 0.22), 36) - 0.4) * 0.26 * Math.sqrt(top / tall);
        return Math.max(0, top + shoulder * tall + crag * tall * (0.3 + top / tall));
      });
      const rock = ctx.createLinearGradient(0, -tall, 0, 0);
      rock.addColorStop(0, t.tone('#8f98a8'));
      rock.addColorStop(0.6, t.tone('#7d8897'));
      rock.addColorStop(1, t.tone('#6f8478'));
      ctx.fillStyle = rock;
      t.under(crest);
      ctx.fill();

      ctx.save();
      t.under(crest);
      ctx.clip();
      // Felsrippen: links Schatten, rechts Licht. Je tiefer, desto größer.
      const ribs = (side: number, fill: string) => {
        ctx.fillStyle = fill;
        ctx.beginPath();
        const gapX = 7;
        for (let n = Math.floor(t.from / gapX) - 6; n <= t.to / gapX + 6; n++) for (let row = 0; row < 7; row++) {
          const id = n * 16 + row;
          const x = (n + t.rand(id, 37)) * gapX;
          const h = crest(x);
          const d = (row + t.rand(id, 38)) * tall * 0.075;
          if (h < tall * 0.16 || d > h * 0.8) continue;
          const lean = (crest(x + 9) - crest(x - 9)) / 18;
          const size = tall * (0.045 + 0.075 * t.rand(id, 39)) * (0.7 + row * 0.12);
          const y = -h + d;
          ctx.moveTo(x, y);
          ctx.lineTo(x - lean * size * 0.5 - size * 0.07, y + size);
          ctx.lineTo(x - lean * size * 0.5 + side * size * 0.36, y + size * 0.92);
        }
        ctx.fill();
      };
      ribs(-1, t.tone('#4a5670', 0.34));
      ribs(1, t.tone('#d3d6d8', 0.3));

      // Schnee reicht in Rinnen verschieden tief hinab.
      const white = css(mix(p.cloudLight, p.skyLow, 0.08 + t.haze * 0.35));
      const depth = (x: number) => Math.max(0, crest(x) - tall * (r.snow + 0.2 * (t.noise(x / 13, 40) - 0.5) + 0.07 * (t.noise(x / 4, 41) - 0.5))) * 0.86;
      if (r.snow < 1) {
        ctx.fillStyle = white;
        ctx.beginPath();
        for (let x = t.from - 2; x <= t.to + 2; x += 2) ctx.lineTo(x, -crest(x) - 2);
        for (let x = t.to + 2; x >= t.from - 2; x -= 2) ctx.lineTo(x, -crest(x) + depth(x) - 2);
        ctx.fill();
        // Schneefelder in Karen unterhalb der Kappe
        ctx.beginPath();
        t.each(34, 40, (n, x) => {
          const h = crest(x);
          if (h < tall * r.snow * 0.8 || t.rand(n, 42) > 0.6) return;
          const y = -h + depth(x) + 8 + 22 * t.rand(n, 43);
          const w = 5 + 9 * t.rand(n, 44);
          const lean = (crest(x + 9) - crest(x - 9)) / 18;
          ctx.moveTo(x - w, y + lean * w);
          ctx.lineTo(x + w * 0.3, y - 3);
          ctx.lineTo(x + w, y - lean * w);
          ctx.lineTo(x + w * 0.1 - lean * 12, y + 10);
        });
        ctx.fill();
      }

      // Die große Schattenseite jedes Gipfels
      for (let n = Math.floor(t.from / gap) - 2; n <= Math.floor(t.to / gap) + 2; n++) {
        const k = peak(n);
        if (crest(k.x) > k.tall + 0.24 * tall) continue;
        const reach = k.left * 0.9;
        const top = -crest(k.x);
        const foot = -k.tall * 0.12;
        ctx.beginPath();
        ctx.moveTo(k.x, top);
        for (let d = 3; d <= reach; d += 3) ctx.lineTo(k.x - d, -crest(k.x - d) - 1);
        for (let j = 1; j <= 11; j++) {
          const v = j / 12;
          const jag = (j % 2 ? 0.08 : -0.05) * gap * (0.5 + t.rand(n * 16 + j, 45));
          ctx.lineTo(k.x - reach * 0.5 * (1 - v) + jag * (1 - v), foot + (top - foot) * v);
        }
        const dark = ctx.createLinearGradient(0, top, 0, foot);
        dark.addColorStop(0, t.tone('#33466f', 0.6, -0.1));
        dark.addColorStop(1, t.tone('#33466f', 0.08, -0.1));
        ctx.fillStyle = dark;
        ctx.fill();
      }
      ctx.restore();
      if (r.trees) {
        // Die Waldgrenze verläuft unruhig, darüber stehen Latschen.
        const line = (x: number) => tall * (r.trees + 0.14 * (t.noise(x / 40, 46) - 0.5));
        wood(t, crest, { kind: 'fir', size: 5.5, at: (x, d) => crest(x) - d < line(x) && t.noise(x / 26 + d / 16, 47) < 0.74 });
      }
      rim(t, crest, 0.4);
      mist(t, tall * 0.42, 0.55);
    },
  };
}

/** Tafelberge als eigene Reihe */
export function tables(o: { id: number; parallax: number; base: number; range: TableRange }): Layer {
  return {
    ...o,
    up: o.range.tall * 1.12,
    down: below(o.base),
    haze: o.range.haze,
    paint(t) {
      const wide = t.to - t.from;
      t.ctx.save();
      t.ctx.translate(t.from, 0);
      drawTables(t.ctx, t.seed, t.p, o.range, t.from, 1, wide, 0, 0.7);
      t.ctx.restore();
      // Wald auf den Schutthalden: Er steht nur, wo schon Halde gemalt ist.
      const slopes: Array<{ x: number; half: number; h: number }> = [];
      const { layer, gap, tall } = o.range;
      t.each(gap, gap, (n) => {
        const r = (c: number) => hash(t.seed, n, 480 + layer * 10 + c);
        if (r(0) >= 0.18) slopes.push({ x: (n + 0.5 + 0.4 * (r(1) - 0.5)) * gap, half: gap * (0.13 + 0.13 * r(3)), h: tall * (0.55 + 0.45 * r(2)) });
      });
      const talus = memo(t, (x) => Math.max(0, ...slopes.map((s) => {
        const d = Math.abs(x - s.x) / s.half;
        return s.h * (d < 1 ? 0.45 : 0.47 * Math.max(0, 1 - (d - 1) / 1.7) ** 1.5);
      })) - 2);
      wood(t, talus, { kind: 'fir', second: 'leaf', share: 0.45, size: 6, at: (x, d) => talus(x) > 3 && d < talus(x) });
      relief(t, talus, 0.7, 0);
      const base: Crest = (x) => 16 + 12 * t.noise(x / 60, 30);
      t.ctx.fillStyle = t.tone('#4f7a55');
      t.under(base);
      t.ctx.fill();
      wood(t, base, { kind: 'fir', second: 'leaf', share: 0.5, size: 6, at: () => true, deepest: 34 });
      mist(t, 46, 0.4);
    },
  };
}
