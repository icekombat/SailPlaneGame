import { describe, expect, it } from 'vitest';
import {
  climbRace, cruise, DAYS, dayRace, duration, GLIDE_DISTANCE, glideRace, HEIGHT, loading, LOADS, performance, positionAt, WEAK_LIFT, type Day,
} from '../src/school/loading';
import { checkLesson, plain } from './school-help';

const [weak, strong] = DAYS;
const time = (day: Day) => ({ light: duration(dayRace('light', day)), heavy: duration(dayRace('heavy', day)) });

describe('Lektion Leicht oder schwer', () => {
  it('ist verständlich', () => {
    checkLesson(loading);
    plain(loading.success as string, loading);
  });

  it('Rennen 1: schwer ist zuerst da, beide kommen gleich tief an', () => {
    const [light, heavy] = LOADS.map(glideRace);
    expect(duration(light) / duration(heavy)).toBeGreaterThan(1.2);
    expect(heavy[0].h1).toBeCloseTo(light[0].h1);
    expect(light[0].h1).toBeGreaterThan(0);
    expect(light[0].x1).toBe(GLIDE_DISTANCE);
  });

  it('Rennen 2: leicht ist deutlich früher oben, schwer steigt aber auch', () => {
    const [light, heavy] = LOADS.map(climbRace);
    expect(duration(heavy) / duration(light)).toBeGreaterThan(2);
    const half = positionAt(heavy, duration(light));
    expect(half.h).toBeGreaterThan(HEIGHT * 0.2);
    expect(half.done).toBe(false);
  });

  it('am schwachen Tag gewinnt deutlich leicht, am starken deutlich schwer', () => {
    const [a, b] = [time(weak), time(strong)];
    expect(a.heavy / a.light).toBeGreaterThan(1.3);
    expect(b.light / b.heavy).toBeGreaterThan(1.07);
    expect([weak.best, strong.best]).toEqual(['light', 'heavy']);
  });

  it('das stimmt auch, wenn die Aufwinde etwas anders sind', () => {
    for (const lift of [WEAK_LIFT - 0.3, WEAK_LIFT, WEAK_LIFT + 0.5]) {
      const t = time({ ...weak, lift });
      expect(t.light, `${lift}`).toBeLessThan(t.heavy);
    }
    for (const lift of [5, 6, 7]) {
      const t = time({ ...strong, lift });
      expect(t.heavy, `${lift}`).toBeLessThan(t.light);
    }
  });

  it('niemand muss dabei auf den Boden, und gedrückt wird nicht schneller als im Spiel möglich', () => {
    for (const day of DAYS) {
      for (const load of LOADS) {
        for (const leg of dayRace(load, day)) expect(leg.h1).toBeGreaterThan(HEIGHT * 0.3);
        const p = performance(load);
        expect(cruise(load, day.lift).speed).toBeLessThanOrEqual(p.bestSpeed * p.pushRatio);
      }
    }
  });

  it('der Ort im Flug beginnt am Start und endet am Ziel', () => {
    const legs = dayRace('light', strong);
    expect(positionAt(legs, 0)).toMatchObject({ x: 0, h: HEIGHT, done: false });
    const end = positionAt(legs, duration(legs) + 1);
    expect(end.done).toBe(true);
    expect(end.x).toBeCloseTo(12_000);
  });
});
