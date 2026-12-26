import { ballast } from './ballast';
import { final } from './final';
import { glide } from './glide';
import { landing } from './landing';
import type { Lesson } from './lesson';
import { LIFT } from './lift';
import { loading } from './loading';
import { speed } from './speed';

export * from './lesson';

export interface Chapter {
  name: string;
  /** Abzeichen, wenn alle Lektionen des Kapitels geschafft sind */
  badge: 'gliding' | 'glider' | 'school' | 'touchdown' | 'homing';
  lessons: readonly Lesson[];
}

const built = (...lessons: Array<Lesson | null>) => lessons.filter((l) => l !== null);

/** Aufbau der Flugschule. Was noch kommen könnte, steht in docs/lehrplan.md. */
const PLAN: readonly Chapter[] = [
  { name: 'Warum fliegt das ohne Motor?', badge: 'gliding', lessons: built(glide, speed) },
  { name: 'Das Flugzeug', badge: 'glider', lessons: built(loading, ballast) },
  { name: 'Aufwinde finden', badge: 'school', lessons: LIFT },
  { name: 'Landen', badge: 'touchdown', lessons: built(landing) },
  { name: 'Auf Strecke', badge: 'homing', lessons: built(final) },
];
export const CHAPTERS = PLAN.filter((c) => c.lessons.length > 0);

export const LESSONS: readonly Lesson[] = CHAPTERS.flatMap((c) => c.lessons);
