import { describe, expect, it } from 'vitest';
import { CLUB, PLANE_IDS, PLANES } from '../src/config/planes';
import { afterSwipe, clampIndex, nearest, reachKm, ROW, stalls } from '../src/ui/hangar-row';

describe('Reihe in der Halle', () => {
  const halves = ROW.map((choice) => (choice === CLUB ? 9 : PLANES[choice].span / 2));
  const centres = stalls(halves, 0.8);

  it('führt zum Vereinsflugzeug und zu jedem Muster', () => {
    expect(ROW).toEqual([CLUB, ...PLANE_IDS]);
  });

  it('stellt die Flugzeuge ohne Berührung nebeneinander', () => {
    for (let i = 1; i < centres.length; i++) {
      expect(centres[i] - centres[i - 1]).toBeGreaterThan((halves[i - 1] + halves[i]) * 0.8);
    }
  });

  it('findet den nächsten Platz und bleibt in der Halle', () => {
    expect(nearest(centres, centres[4] + 1)).toBe(4);
    expect(clampIndex(-1)).toBe(0);
    expect(clampIndex(99)).toBe(ROW.length - 1);
  });

  it('geht nach einem kurzen Wisch ein Flugzeug weiter, nach einem Zittern keines', () => {
    expect(afterSwipe(centres, 3, centres[3] + 2, -60)).toBe(4);
    expect(afterSwipe(centres, 3, centres[3] - 2, 60)).toBe(2);
    expect(afterSwipe(centres, 3, centres[3] + 0.3, -10)).toBe(3);
    expect(afterSwipe(centres, 0, -2, 80)).toBe(0);
    // Wer weit zieht, bleibt dort, wo er loslässt.
    expect(afterSwipe(centres, 3, centres[7], -900)).toBe(7);
  });

  it('nennt die Gleitzahl als Strecke aus 1.000 m Höhe', () => {
    expect(reachKm(PLANES.discus.polar.glide)).toBe(42);
  });
});
