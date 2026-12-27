import { describe, expect, it } from 'vitest';
import { ALL_SIGHTS } from '../src/config/sights';
import { arrange, WALL } from '../src/render/base/memories';

describe('Fotos auf der Schautafel', () => {
  const counts = Array.from({ length: ALL_SIGHTS.length + 1 }, (_, i) => i);

  it.each(counts)('hängt %i Fotos ohne Überlappung auf die Tafel', (count) => {
    const slots = arrange(count);
    expect(slots.length).toBeGreaterThanOrEqual(Math.max(count, 8));
    // Umriss samt Schieflage
    const boxes = slots.map(({ x, y, w, h, tilt }) => {
      const [c, s] = [Math.cos(tilt), Math.abs(Math.sin(tilt))];
      const [hw, hh] = [(w * c + h * s) / 2, (w * s + h * c) / 2];
      return { x0: x - hw, x1: x + hw, y0: y - hh, y1: y + hh };
    });
    for (const [i, a] of boxes.entries()) {
      expect(a.x0).toBeGreaterThanOrEqual(0);
      expect(a.y0).toBeGreaterThanOrEqual(0);
      expect(a.x1).toBeLessThanOrEqual(WALL.width);
      expect(a.y1).toBeLessThanOrEqual(WALL.height);
      for (const b of boxes.slice(i + 1)) expect(a.x1 <= b.x0 || b.x1 <= a.x0 || a.y1 <= b.y0 || b.y1 <= a.y0).toBe(true);
    }
  });
});
