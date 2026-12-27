import { describe as suite, expect, it } from 'vitest';
import { PLANE_IDS, PLANES, waterFor } from '../src/config/planes';
import { clip, curveOf, DEEPEST, kilometres, pointAt, rangeFor } from '../src/flight/curve';
import { CLUB_PERFORMANCE, polarOf } from '../src/flight/polar';
import { LessonRun, createStudent } from '../src/school/run';
import { runOf, speed } from '../src/school/speed';
import { describe, type ChartData } from '../src/ui/polar-chart';
import { strange } from './school-help';

suite('Die Kurve Tempo gegen Sinken', () => {
  it('kommt aus der echten Rechnung: am weitesten beim Datenblatt, am wenigsten Sinken ebenso', () => {
    for (const id of PLANE_IDS) {
      const { polar } = PLANES[id];
      const curve = curveOf(polarOf(PLANES[id]));
      expect(Math.abs(curve.far.speed - polar.glideSpeed), id).toBeLessThan(3);
      expect(kilometres(curve.far), id).toBeCloseTo(polar.glide, 0);
      expect(Math.abs(curve.long.speed - polar.sinkSpeed), id).toBeLessThan(4);
      expect(curve.long.sink, id).toBeCloseTo(polar.sink, 2);
    }
    const club = curveOf(CLUB_PERFORMANCE);
    expect(club.long.speed).toBeLessThan(club.far.speed);
  });

  it('Wasser macht schneller, aber nicht schlechter im Gleiten', () => {
    for (const id of PLANE_IDS.filter((p) => waterFor(PLANES[p]) > 0)) {
      const [light, heavy] = [0, waterFor(PLANES[id])].map((water) => curveOf(polarOf(PLANES[id], water)));
      expect(heavy.far.speed, id).toBeGreaterThan(light.far.speed);
      expect(kilometres(heavy.far), id).toBeCloseTo(kilometres(light.far), 1);
      expect(heavy.long.sink, id).toBeGreaterThan(light.long.sink);
    }
  });

  it('wird unten sauber abgeschnitten, und alle Kurven passen nach rechts ins Bild', () => {
    const curves = PLANE_IDS.map((id) => curveOf(polarOf(PLANES[id])));
    const range = rangeFor(curves);
    for (const curve of curves) {
      const seen = clip(curve.points, DEEPEST);
      expect(Math.max(...seen.map((p) => p.sink))).toBeLessThanOrEqual(DEEPEST);
      expect(seen.at(-1)!.speed).toBeLessThan(range.speed);
    }
  });

  it('die drei Fähnchen der Lektion liegen auf der Kurve, die der Lehrer danach zeigt', () => {
    const run = new LessonRun(speed);
    const student = createStudent(run);
    let stages = new Set<number>();
    while (!run.outcome) {
      run.tick(student());
      stages = stages.add(runOf(run.game).chart);
    }
    const { points } = runOf(run.game);
    expect(points).toHaveLength(3);
    for (const point of points) expect(pointAt(polarOf(PLANES.ls4), point.speed).sink).toBeCloseTo(point.sink, 6);
    expect([...stages].sort()).toContain(1);
  });

  it('die Beschreibung zum Vorlesen nennt Zahlen nur auf Wunsch', () => {
    const curve = curveOf(polarOf(PLANES.ls4));
    const data: ChartData = { range: rangeFor([curve]), curves: [{ curve, tone: 'main' }], far: true, long: true };
    expect(describe(data, false)).not.toMatch(/km\/h/);
    expect(describe(data, true)).toMatch(/100 km\/h/);
  });

  it('das Fachwort Polare fällt erst ab der Tempo-Lektion', () => {
    expect(strange('Deine Polare', { id: 'glide' } as never)).not.toEqual([]);
    expect(strange('Deine Polare', { id: 'speed' } as never)).toEqual([]);
  });
});
