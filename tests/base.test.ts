import { describe, expect, it } from 'vitest';
import { Airfield } from '../src/render/base/airfield';

describe('Flugplatz als Startbildschirm', () => {
  const screens = [[1280, 720], [1920, 1080], [2560, 1080], [1024, 768], [768, 1024], [390, 844], [360, 640], [844, 390], [667, 375]] as const;

  it.each(screens)('zeigt bei %i x %i jeden Ort groß genug zum Antippen', (width, height) => {
    for (const [place, a] of Object.entries(Airfield.areas(width, height))) {
      const [x, y] = [a.left + a.width / 2, a.top + a.height / 2];
      expect(x, `${place} waagerecht`).toBeGreaterThan(0);
      expect(x, `${place} waagerecht`).toBeLessThan(width);
      expect(y, `${place} senkrecht`).toBeGreaterThan(0);
      expect(a.top + a.height, `${place} unten`).toBeLessThan(height);
      expect(a.width, `${place} Breite`).toBeGreaterThan(24);
      expect(a.height, `${place} Höhe`).toBeGreaterThan(18);
    }
  });
});
