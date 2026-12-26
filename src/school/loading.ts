import { PLANES, type Plane, type PlaneId } from '../config/planes';
import { REGIONS } from '../config/regions';
import { CLIMB, glideDrag, polarOf, SPEED } from '../flight/polar';
import type { WorkshopLesson } from './lesson';

/** Drei Muster mit deutlich verschiedener Flächenbelastung, die leichteste zuerst */
export const CHOICES = ['k8', 'ls4', 'asw27'] as const satisfies readonly PlaneId[];

/** Mensch mit Fallschirm in kg. Weniger oder mehr ist auf einem Sitz meist nicht zugelassen. */
const PERSON = { min: 70, usual: 90, max: 110 };

export interface Build {
  plane: Plane;
  /** Alles, was in das leere Flugzeug kommt: Mensch und Wasser, in kg */
  payload: number;
}

export const START_BUILD: Build = { plane: PLANES.ls4, payload: 150 };

export const payloadRange = (p: Plane) => ({ min: PERSON.min, max: Math.min(p.maxMass - p.empty, PERSON.max + p.tank) });
export const refit = (plane: Plane, payload: number): Build => ({ plane, payload: Math.min(payload, payloadRange(plane).max) });

/** Flugmasse in kg und Flächenbelastung in kg/m². Was über den üblichen Menschen hinausgeht, ist Wasser. */
export function weigh({ plane, payload }: Build) {
  const water = Math.min(plane.tank, Math.max(0, payload - PERSON.usual));
  const mass = plane.empty + payload;
  return { person: payload - water, water, mass, load: mass / plane.area };
}

const polarAt = ({ plane, payload }: Build) => polarOf(plane, plane.empty + payload - plane.polar.mass);

/** Kennzahlen der Polare in km/h und m/s */
export function figures(build: Build) {
  const p = polarAt(build);
  return { bestSpeed: p.bestSpeed / SPEED, glide: build.plane.polar.glide, sink: p.slow!.sink / CLIMB };
}

export interface Day {
  id: 'weak' | 'strong';
  name: string;
  task: string;
  /** Steigen der Luft mitten im Bart in m/s und Radius des Barts in m */
  core: number;
  radius: number;
  /** So viel muss der gerundete Wert mindestens erreichen: Steigen in m/s oder Schnitt in km/h */
  goal: number;
}

export const DAYS: readonly [Day, Day] = [
  { id: 'weak', name: 'Schwacher Tag', task: 'Steig schnell', core: 2, radius: 120, goal: 0.8 },
  { id: 'strong', name: 'Starker Tag', task: 'Komm schnell voran', core: 5, radius: 300, goal: 130 },
];

const GRAVITY = 9.81;

/**
 * Bestes Steigen im Bart über alle üblichen Schräglagen. In der Mitte steigt die Luft am stärksten, zum Rand hin nimmt es
 * quadratisch ab. Im Flug kreisen im Spiel alle Muster gleich eng, hier zählt der echte Kreis:
 * Sein Radius wächst mit dem Quadrat der Fahrt, und genau darauf kommt es bei der Flächenbelastung an.
 */
export function climbIn(day: Day, build: Build) {
  const { speed, sink } = polarAt(build).slow!;
  const v = speed / SPEED / 3.6;
  let best = { climb: -Infinity, radius: 0 };
  for (let bank = 20; bank <= 45; bank += 0.5) {
    const phi = (bank * Math.PI) / 180;
    const n = 1 / Math.cos(phi);
    const radius = (v * v * n) / (GRAVITY * Math.tan(phi));
    const climb = day.core * (1 - (radius / day.radius) ** 2) - (sink / CLIMB) * n ** 1.5;
    if (climb > best.climb) best = { climb, radius };
  }
  return best;
}

/** Schnitt aus Kreisen und Gleiten bei der besten Fahrt dazwischen, in km/h. Das ist die Rechnung von MacCready. */
export function travel(build: Build, climb: number) {
  let best = { average: 0, cruise: figures(build).bestSpeed };
  if (climb <= 0) return best;
  const p = polarAt(build);
  for (let cruise = 50; cruise <= build.plane.vne; cruise++) {
    const speed = cruise * SPEED;
    const sink = (glideDrag(p, speed) * speed) / CLIMB;
    const average = (cruise * climb) / (climb + sink);
    if (average > best.average) best = { average, cruise };
  }
  return best;
}

/** Aussicht für einen Tag. `value` ist gerundet wie in der Anzeige, damit Zahl und Urteil nie auseinandergehen. */
export function outlook(day: Day, build: Build) {
  const { climb, radius } = climbIn(day, build);
  const { average, cruise } = travel(build, climb);
  const value = day.id === 'weak' ? Math.round(climb * 10) / 10 : Math.round(average);
  return { climb, radius, average, cruise, value, solved: value >= day.goal };
}

/** Warum es so gut oder schlecht geht, und was man als Nächstes probieren kann */
export function explain(day: Day, build: Build): string {
  const { plane, payload } = build;
  const { climb, cruise, solved } = outlook(day, build);
  const lightest = plane.id === CHOICES[0];
  if (day.id === 'weak') {
    if (solved) return 'Geschafft! Wenig Last heißt langsam und eng kreisen. So bleibst du mitten im Bart.';
    if (lightest) return 'Fast! Der enge Kreis passt. Mit weniger Gewicht wird er noch enger und du sinkst weniger.';
    if (climb <= 0) return 'Zu viel Last: Du musst schnell fliegen, der Kreis wird weit. Am Rand trägt der Bart nicht mehr.';
    if (payload > PERSON.usual) return 'Viel Last braucht viel Fahrt, das macht den Kreis weit. Am Rand steigt die Luft kaum. Mach es leichter.';
    return 'Viel leichter geht dieses Flugzeug nicht. Nimm eins mit weniger Gewicht je Quadratmeter Flügel.';
  }
  if (solved) return 'Geschafft! Viel Last macht das Gleiten schnell. Das kostet Steigen, aber breite, starke Bärte gleichen es aus.';
  if (lightest) return `Steigt prima, gleitet zum nächsten Bart aber nur mit ${Math.round(cruise)} km/h. Noch schneller sinkt es zu stark.`;
  if (payload < payloadRange(plane).max - 30) return 'Hier hilft mehr Last: Du gleitest schneller, und so starke Bärte heben auch ein schweres Flugzeug.';
  return 'Voll beladen und schon schnell. Mit kleinerem Flügel und besserer Gleitzahl geht noch mehr.';
}

/** Flächenbelastung: am selben Flugzeug sehen, was Gewicht je Quadratmeter Flügel ändert */
export const loading: WorkshopLesson = {
  kind: 'workshop',
  id: 'loading',
  name: 'Flächenbelastung',
  labels: ['Was das ist', 'Was mehr Last ändert', 'So probierst du es aus'],
  why: 'Teile das Gewicht des Flugzeugs durch die Fläche seiner Flügel. Dann weißt du, wie viele Kilo jeder Quadratmeter trägt: die Flächenbelastung.',
  look: 'Mit mehr Last fliegt dasselbe Flugzeug schneller und gleitet trotzdem gleich weit. Dafür braucht es weitere Kreise und steigt schlechter.',
  fly: 'Wähl ein Flugzeug und schieb am Regler, wie viel hineinkommt. Du siehst sofort, wie es an einem schwachen und an einem starken Tag fliegt.',
  goal: 'Schaff an beiden Tagen das Ziel',
  success: 'Wenig Last steigt gut, viel Last fliegt schnell. Das beste Flugzeug gibt es nicht, nur das passende für den Tag.',
  weather: 'cumulus',
  seed: 7,
  region: REGIONS.heide,
};
