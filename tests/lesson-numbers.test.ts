import { describe, expect, it } from 'vitest';
import { PLANES } from '../src/config/planes';
import { CHOICES, climbIn, DAYS, explain, figures, outlook, payloadRange, refit, START_BUILD, travel, weigh, type Build } from '../src/school/numbers';

const [weak, strong] = DAYS;
const all: Build[] = CHOICES.flatMap((id) => {
  const { min, max } = payloadRange(PLANES[id]);
  return Array.from({ length: max - min + 1 }, (_, i) => ({ plane: PLANES[id], payload: min + i }));
});
const solving = (day: typeof weak) => all.filter((b) => outlook(day, b).solved);

describe('Flächenbelastung', () => {
  it('rechnet mit den echten Massen und bleibt in den zugelassenen Grenzen', () => {
    for (const build of all) {
      const { person, water, mass, load } = weigh(build);
      expect(mass).toBeLessThanOrEqual(build.plane.maxMass);
      expect(water).toBeLessThanOrEqual(build.plane.tank);
      expect(person).toBeGreaterThanOrEqual(70);
      expect(person).toBeLessThanOrEqual(110);
      expect(person + water + build.plane.empty).toBe(mass);
      expect(load).toBeCloseTo(mass / build.plane.area);
    }
    expect(Math.round(weigh({ plane: PLANES.asw27, payload: 89 }).load)).toBe(36);
    expect(Math.round(weigh({ plane: PLANES.asw27, payload: 265 }).load)).toBe(56);
    expect(Math.round(weigh({ plane: PLANES.k8, payload: 89 }).load)).toBe(20);
  });

  it('zeigt bei der Flugmasse aus dem Datenblatt genau dessen Werte', () => {
    for (const id of CHOICES) {
      const plane = PLANES[id];
      const f = figures({ plane, payload: plane.polar.mass - plane.empty });
      expect(f.bestSpeed).toBeCloseTo(plane.polar.glideSpeed);
      expect(f.sink).toBeCloseTo(plane.polar.sink);
    }
  });

  it('mehr Last: schneller, weitere Kreise, schlechteres Steigen', () => {
    for (const id of CHOICES) {
      const plane = PLANES[id];
      const { min, max } = payloadRange(plane);
      const [light, heavy] = [min, max].map((payload) => ({ plane, payload }));
      expect(figures(heavy).bestSpeed).toBeGreaterThan(figures(light).bestSpeed);
      for (const day of DAYS) {
        expect(climbIn(day, heavy).climb).toBeLessThan(climbIn(day, light).climb);
        expect(climbIn(day, heavy).radius).toBeGreaterThan(climbIn(day, light).radius);
      }
      expect(outlook(strong, heavy).average).toBeGreaterThan(outlook(strong, light).average);
    }
  });

  it('der Schnitt ist nie schneller als das Gleiten und null, wo nichts steigt', () => {
    for (const build of all) {
      const { average, cruise } = outlook(strong, build);
      expect(average).toBeLessThan(cruise);
      expect(cruise).toBeLessThanOrEqual(build.plane.vne);
    }
    expect(travel(START_BUILD, 0).average).toBe(0);
  });

  it('jeder Tag hat genau ein passendes Muster, mit Spielraum am Regler', () => {
    for (const [day, id] of [[weak, 'k8'], [strong, 'asw27']] as const) {
      const good = solving(day);
      expect(new Set(good.map((b) => b.plane.id))).toEqual(new Set([id]));
      expect(good.length).toBeGreaterThanOrEqual(15);
    }
  });

  it('nichts ist geschenkt: weder die Ausgangsstellung noch das bloße Wechseln des Musters', () => {
    for (const id of CHOICES) for (const day of DAYS) expect(outlook(day, refit(PLANES[id], START_BUILD.payload)).solved, `${day.id} ${id}`).toBe(false);
  });

  it('erklärt jede Stellung knapp und lobt nur, was gelöst ist', () => {
    for (const day of DAYS) {
      for (const build of all) {
        const text = explain(day, build);
        expect(text.length).toBeLessThan(115);
        expect(text.startsWith('Geschafft')).toBe(outlook(day, build).solved);
      }
    }
  });
});
