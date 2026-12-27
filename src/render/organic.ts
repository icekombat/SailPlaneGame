import { smoothstep } from '../core/math';
import { hash } from '../core/random';

/** Weiches Rauschen in zwei Richtungen, 0..1. Anders als eine schräg gelesene Linie bildet es keine Streifen. */
export function noise2(seed: number, x: number, y: number, channel: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const u = smoothstep(0, 1, x - ix);
  const v = smoothstep(0, 1, y - iy);
  const at = (i: number, j: number) => hash(seed, i * 7919 + j, channel);
  const top = at(ix, iy) + (at(ix + 1, iy) - at(ix, iy)) * u;
  const low = at(ix, iy + 1) + (at(ix + 1, iy + 1) - at(ix, iy + 1)) * u;
  return top + (low - top) * v;
}

/**
 * Versatz einer Grenze quer zum Flug in Metern, in Tiefe `d`. `id` zählt die Stützstellen
 * der ganzen Welt, so rechnen beide Nachbarn dieselbe Linie aus.
 */
export function sway(id: number, d: number): number {
  const a = (id * 2.399) % (Math.PI * 2);
  // An der Geländelinie bleibt es genau, sonst bekäme sie Zacken.
  return (21 * Math.sin(d * 0.047 + a) + 9 * Math.sin(d * 0.121 + a * 3.1) + 14 * Math.sin(a * 7.7)) * Math.min(1, d / 30);
}

/** Versatz einer Grenze längs zum Flug in Tiefeneinheiten. Die Geländelinie selbst (0) bleibt genau. */
export function dip(id: number, depth: number): number {
  if (depth <= 0 || !Number.isFinite(depth)) return 0;
  return Math.min(depth, 130) * (0.055 * Math.sin(id * 0.19 + depth) + 0.036 * Math.sin(id * 0.071 + depth * 2.3));
}

/** Tiefe eines Wegs über der Stützstelle `id`. Er hängt nur vom Ort ab und läuft über Grenzen weiter. */
export const wayDepth = (id: number, base: number, swing: number, phase: number) =>
  base + swing * (Math.sin(id * 0.085 + phase) + 0.45 * Math.sin(id * 0.23 + phase * 2.7));

/** Stützstelle eines Bachs in der Tiefe `d`, der oben bei `k` entspringt */
export const streamCell = (k: number, d: number) => k + 2.6 * Math.sin(d / 34 + k) + 1.4 * Math.sin(d / 13) + d * 0.012;
