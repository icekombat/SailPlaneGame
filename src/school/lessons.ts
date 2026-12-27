import { ballast } from './ballast';
import { blue } from './blue';
import { circle } from './circle';
import { cloud } from './cloud';
import { final } from './final';
import { glide } from './glide';
import { landing } from './landing';
import type { Lesson } from './lesson';
import { loading } from './loading';
import { numbers } from './numbers';
import { sink } from './sink';
import { slope } from './slope';
import { solo } from './solo';
import { speed } from './speed';
import { steer } from './steer';
import { street } from './street';
import { wave } from './wave';
import { weg } from './weg';
import { weite } from './weite';
import { seite } from './seite';
import { klappen } from './klappen';

export * from './lesson';

export interface Chapter {
  name: string;
  /** Abzeichen, wenn alle Lektionen des Kapitels geschafft sind */
  badge: 'gliding' | 'glider' | 'school' | 'touchdown' | 'homing';
  lessons: readonly Lesson[];
}

/** Der Lernweg. Jede Lektion öffnet die nächste, siehe progress.ts und docs/flugschule-plan.md. */
export const CHAPTERS: readonly Chapter[] = [
  { name: 'Erste Schritte', badge: 'gliding', lessons: [steer, sink, circle] },
  { name: 'Allein fliegen', badge: 'touchdown', lessons: [landing, solo] },
  { name: 'Aufwinde finden', badge: 'school', lessons: [cloud, blue, street, slope, wave] },
  { name: 'Weit kommen', badge: 'homing', lessons: [glide, speed, final] },
  { name: 'Für Neugierige', badge: 'glider', lessons: [loading, ballast] },
];

export const LESSONS: readonly Lesson[] = CHAPTERS.flatMap((c) => c.lessons);

/** Für die höheren Stufen: freiwillig, nach dem Alleinflug offen, zählt extra. */
export const ADVANCED: readonly Lesson[] = [weg, weite, seite, klappen];

/** Freiwillige Zugaben. Sie öffnen sich mit der genannten Lektion und zählen nicht zum Fortschritt. */
export const EXTRAS: ReadonlyArray<{ lesson: Lesson; after: Lesson }> = [{ lesson: numbers, after: loading }];
