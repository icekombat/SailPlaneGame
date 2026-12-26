import type { AirKind, FlightLog, FlightPoint } from './flight-log';

/** `circle` kreisen, `line` geradeaus in tragender Luft, `glide` geradeaus ohne Hilfe */
export type SegmentKind = 'circle' | 'line' | 'glide';

/** Abschnitt zwischen zwei Punkten. Der nächste beginnt, wo dieser endet. */
export interface Segment {
  kind: SegmentKind;
  /** null = unbekannt oder keine */
  air: AirKind | null;
  from: number;
  to: number;
  seconds: number;
  /** Zurückgelegter Weg */
  metres: number;
  /** Gewonnene Höhe. Nur in Fahrt getauschte Höhe zählt nicht. */
  gain: number;
}

interface Run {
  kind: SegmentKind;
  air: AirKind | null;
  from: number;
  to: number;
}

/** Höhe samt der Höhe, die in der Fahrt steckt. */
export function energyHeights({ points, scale }: FlightLog): Float64Array {
  // Fehlt die Fahrt irgendwo, wäre der Wechsel dort ein Sprung.
  const known = points.every((p) => p.speed !== undefined);
  return Float64Array.from(points, (p) => p.alt + (known ? p.speed! ** 2 / (2 * scale.gravity) : 0));
}

/** Ohne Wissen über die Luft trägt sie, wenn es über die Dauer eines Kreises nicht abwärts ging. */
function holdsHeight(points: readonly FlightPoint[], energy: Float64Array, seconds: number): boolean[] {
  let a = 0;
  let b = 0;
  return points.map((p) => {
    while (points[a].time < p.time - seconds / 2) a++;
    while (b < points.length - 1 && points[b].time < p.time + seconds / 2) b++;
    return b > a && energy[b] >= energy[a];
  });
}

const same = (a: Run, b: Run) => a.kind === b.kind && (a.kind === 'circle' || a.air === b.air);

function joined(runs: Run[]): Run[] {
  const out: Run[] = [];
  for (const run of runs) {
    const last = out[out.length - 1];
    if (last && same(last, run)) last.to = run.to;
    else out.push({ ...run });
  }
  return out;
}

/** Was beim Kreisen am häufigsten getragen hat. */
function mainAir(points: readonly FlightPoint[], { from, to }: Run): AirKind | null {
  const seconds = new Map<AirKind, number>();
  let best: AirKind | null = null;
  for (let i = from + 1; i <= to; i++) {
    const { air } = points[i];
    if (!air) continue;
    seconds.set(air, (seconds.get(air) ?? 0) + points[i].time - points[i - 1].time);
    if (!best || seconds.get(air)! > seconds.get(best)!) best = air;
  }
  return best;
}

export function segmentsOf(log: FlightLog, energy: Float64Array): Segment[] {
  const { points, scale } = log;
  if (points.length < 2) return [];
  const holds = points.some((p) => p.air === undefined) ? holdsHeight(points, energy, scale.circle) : null;
  let runs = joined(points.slice(1).map((p, n): Run => {
    const at = { from: n, to: n + 1 };
    if (p.circling) return { kind: 'circle', air: null, ...at };
    const carried = p.air === undefined ? holds![n + 1] : p.air !== null;
    return { kind: carried ? 'line' : 'glide', air: p.air ?? null, ...at };
  }));
  const isShort = (r: Run) => r.kind !== 'circle' && points[r.to].time - points[r.from].time < scale.circle;
  // Kurze Lücken gehören zu dem, was davor und danach geschieht.
  runs = joined(runs.map((r, i) => {
    const [before, after] = [runs[i - 1], runs[i + 1]];
    return isShort(r) && before && after && same(before, after) ? { ...before, from: r.from, to: r.to } : r;
  }));
  // Wer einen Bart nur durchfliegt, wird davon nicht getragen.
  runs = joined(runs.map((r) => (r.kind === 'line' && isShort(r) ? { ...r, kind: 'glide', air: null } : r)));
  return runs.map((r) => ({
    ...r,
    air: r.kind === 'circle' ? mainAir(points, r) : r.air,
    seconds: points[r.to].time - points[r.from].time,
    metres: points[r.to].x - points[r.from].x,
    gain: energy[r.to] - energy[r.from],
  }));
}
