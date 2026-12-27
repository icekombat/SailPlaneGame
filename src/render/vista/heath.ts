import { mist, relief, wood } from './brush';
import type { Crest, Pane } from './pane';
import type { Layer } from './panorama';
import { farmstead } from './plains';
import { STYLES } from './places';

/** Unregelmäßige Polster in einer Farbe, über den ganzen Hang gestreut */
function cushions(t: Pane, top: Crest, color: string, alpha: number, channel: number, share: number, size: number): void {
  const { ctx } = t;
  ctx.fillStyle = t.tone(color, alpha);
  ctx.beginPath();
  t.each(size * 1.7, size * 4, (n, x) => {
    for (let row = 0; row < 7; row++) {
      const id = n * 16 + row;
      const d = row * 6.5 + 6 * t.rand(id, channel);
      const at = x + size * 1.7 * t.rand(id, channel + 1);
      // Große Flächen statt Sprenkel: benachbarte Polster gehören zusammen.
      if (t.noise(at / 62 + d / 17, channel) > share) continue;
      const w = size * (0.7 + 1.3 * t.rand(id, channel + 2)) * (1 + d / 90);
      const y = -top(at) + d + 1;
      ctx.moveTo(at + w, y);
      ctx.ellipse(at, y, w, w * 0.16 + 0.5, (t.rand(id, channel + 3) - 0.5) * 0.16, 0, Math.PI * 2);
    }
  });
  ctx.fill();
}

/** Sandweg, der sich durch die Heide schlängelt und nach vorn breiter wird */
function way(t: Pane, top: Crest, depth: number, swing: number, width: number, phase: number): void {
  const { ctx } = t;
  for (const [grow, color] of [[1.9, '#8c8a62'], [1, '#e6d6ae']] as const) {
    ctx.strokeStyle = t.tone(color);
    ctx.lineWidth = width * grow;
    ctx.beginPath();
    for (let x = t.from - 4; x <= t.to + 4; x += 4) ctx.lineTo(x, -top(x) + depth + swing * (Math.sin(x / 71 + phase) + 0.5 * Math.sin(x / 29 + phase * 2)));
    ctx.stroke();
  }
}

function junipers(t: Pane, top: Crest): void {
  const { ctx } = t;
  for (const [color, wide, shift] of [['#35573f', 1, 0], ['#5b7d56', 0.45, 0.5]] as const) {
    ctx.fillStyle = t.tone(color);
    ctx.beginPath();
    t.each(52, 40, (n, x) => {
      if (t.rand(n, 11) > 0.62) return;
      const d = 5 + 24 * t.rand(n, 12);
      // Wacholder steht in Trupps.
      const count = 1 + Math.floor(5 * t.rand(n, 13));
      for (let k = 0; k < count; k++) {
        const at = x + k * 3.1 + 3 * t.rand(n * 8 + k, 14);
        const tall = (3 + 4.5 * t.rand(n * 8 + k, 15)) * (1 + d / 60);
        const half = tall * 0.2 * wide;
        const y = -top(at) + d + 2.5 * t.rand(n * 8 + k, 16);
        const cx = at + tall * 0.2 * shift;
        ctx.moveTo(cx - half * 0.7, y);
        ctx.quadraticCurveTo(cx - half * 1.5, y - tall * 0.45, cx, y - tall);
        ctx.quadraticCurveTo(cx + half * 1.5, y - tall * 0.45, cx + half * 0.7, y);
      }
    });
    ctx.fill();
  }
}

/** Blühende Heide mit Birken, Wacholder, Sandwegen und Schnucken */
export const heather: Layer = {
  id: 3, parallax: 0.13, base: 19, up: 46, down: 62, haze: 0.18,
  paint(t) {
    const { ctx } = t;
    const top: Crest = (x) => 2 + 13 * t.noise(x / 160, 1) * t.noise(x / 57, 2) + 3 * t.noise(x / 80, 3);
    // Wald am hinteren Rand, der die Kuppen voneinander trennt
    wood(t, (x) => top(x) + 7 * t.noise(x / 90, 4), { kind: 'pine', second: 'birch', share: 0.3, size: 5, deepest: 9, at: (x) => t.noise(x / 55, 5) < 0.58 });
    const g = ctx.createLinearGradient(0, -12, 0, 34);
    g.addColorStop(0, t.tone('#b793bd'));
    g.addColorStop(1, t.tone('#8f6795'));
    ctx.fillStyle = g;
    t.under(top);
    ctx.fill();
    cushions(t, top, '#cfa0ca', 0.75, 20, 0.42, 6);
    cushions(t, top, '#7a4d82', 0.6, 24, 0.36, 5);
    cushions(t, top, '#a4a465', 0.9, 6, 0.3, 8);
    cushions(t, top, '#e2cf9c', 0.85, 34, 0.17, 4);
    relief(t, top, 0.35, 0.65);
    way(t, top, 9, 3.5, 1.3, 1);
    way(t, top, 24, 7, 2.2, 4);
    wood(t, (x) => top(x) - 3, { kind: 'birch', second: 'pine', share: 0.45, size: 6, deepest: 5, at: (x) => t.noise(x / 26, 10) < 0.3 });
    junipers(t, top);
    // Alte Höfe unter Eichen und Schafställe
    t.each(280, 60, (n, x) => {
      const at = x + 150 * t.rand(n, 17);
      if (t.rand(n, 18) < 0.55) farmstead(t, STYLES.north, n * 8 + 1, at, -top(at) + 15, 6);
    });
    t.each(170, 60, (n, x) => {
      if (t.rand(n, 13) > 0.7) return;
      const depth = 13 + 16 * t.rand(n, 19);
      for (const [color, size, rise] of [['#8f8a80', 1.5, 0], ['#f3efe4', 1.2, 0.5]] as const) {
        ctx.fillStyle = t.tone(color, 1, -0.06);
        ctx.beginPath();
        for (let k = 0; k < 17; k++) {
          const at = x + 44 * t.rand(n * 32 + k, 7);
          const y = -top(at) + depth + 6 * t.rand(n * 32 + k, 8) - rise;
          ctx.moveTo(at + size, y);
          ctx.ellipse(at, y, size, size * 0.65, 0, 0, Math.PI * 2);
        }
        ctx.fill();
      }
    });
    mist(t, 16, 0.2);
  },
};
