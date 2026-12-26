import { describe, expect, it } from 'vitest';
import { Quality } from '../src/render/quality';

/** Lässt Bilder laufen, deren Abstand von der Schärfe abhängt. */
function run(q: Quality, seconds: number, dt: (scale: number, n: number) => number): number {
  let changes = 0;
  for (let t = 0, n = 0; t < seconds; n++) {
    const step = dt(q.scale, n);
    if (q.note(step)) changes++;
    t += step;
  }
  return changes;
}

describe('Qualitätsstufe', () => {
  it('bleibt auf schnellen Geräten scharf, auch bei einzelnen Aussetzern', () => {
    const q = new Quality();
    expect(run(q, 120, (_, n) => (n % 10 === 0 ? 0.05 : 1 / 60))).toBe(0);
    expect(q.scale).toBe(1);
  });

  it('senkt die Schärfe, wenn das Gerät dauerhaft nicht nachkommt, und bleibt dann dabei', () => {
    const q = new Quality();
    run(q, 60, (scale) => 0.03 * scale * scale);
    expect(q.scale).toBe(0.8);
    expect(run(q, 300, (scale) => 0.03 * scale * scale)).toBe(0);
  });

  it('nimmt den Schritt zurück, wenn ein Sparmodus die Bildrate begrenzt', () => {
    const q = new Quality();
    expect(run(q, 300, () => 1 / 30)).toBe(2);
    expect(q.scale).toBe(1);
  });

  it('lässt sich von Pausen und verdeckten Fenstern nicht beirren', () => {
    const q = new Quality();
    expect(run(q, 60, () => 0.1)).toBe(0);
    for (let n = 0; n < 1000; n++) q.note(0);
    expect(run(q, 60, (_, n) => (n % 60 === 0 ? 0.1 : 0.03))).toBe(0);
    expect(q.scale).toBe(1);
  });
});
