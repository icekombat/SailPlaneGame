/** Zufallszahl in [0, 1), die nur von Seed, Index und Kanal abhängt. */
export function hash(seed: number, index: number, channel = 0): number {
  let h = Math.imul(seed | 0, 0x9e3779b1) ^ Math.imul(index | 0, 0x85ebca6b) ^ Math.imul(channel | 0, 0xc2b2ae35);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

/** Weiches Rauschen in [0, 1]. */
export function noise(seed: number, x: number, channel = 0): number {
  const i = Math.floor(x);
  const f = x - i;
  const t = f * f * (3 - 2 * f);
  return hash(seed, i, channel) * (1 - t) + hash(seed, i + 1, channel) * t;
}
